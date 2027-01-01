"use server";

import { revalidatePath } from "next/cache";
import { arrivedText, canChange, expenseChange, friendDraft, MAX_FRIEND_TITLE, mid, removedText, type FriendAccess, type FriendExpense } from "@/lib/friends";
import { costsFor, friendGate } from "@/lib/guest";
import { advanceFrom, askOf, balances, readExpense, whoPaysWhom, type Person, type SharedBook } from "@/lib/sharedExpenses";
import { BILL_MAX_BYTES, BILL_TYPES, billExists, billUploadTarget, setBill } from "@/lib/store/expenses";
import * as store from "@/lib/store/sharedExpenses";
import { todayIst } from "@/lib/todo";

// What a signed-in friend can do with the costs: add what their own family
// paid, change or remove only that, and say they have paid someone back.
// Which family they are comes from who is signed in, never from the browser.

export type Result = { ok: true; id?: string } | { ok: false; error: string };

const STALE = "This changed a moment ago. Look at the costs again, then try once more.";

interface Ctx {
  eventId: string;
  userId: string;
  hostName: string;
  access: FriendAccess;
  book: SharedBook;
  me: Person;
  advances: boolean;
  /** How this person is named in Changes, and their family. */
  by: store.Actor;
}

async function asFriend(slug: string, work: (c: Ctx) => Promise<string | Result | void>): Promise<Result> {
  try {
    const gate = await friendGate(slug);
    if (!gate.ok) return { ok: false, error: gate.reason === "signed_out" ? "Please sign in again." : "You can’t see this event any more." };
    const { friend, userId } = gate;
    const { event } = friend;
    if (!event.access.costs) return { ok: false, error: `${event.hostName} has switched the costs off.` };
    const { book, me: id, advances } = await costsFor(friend);
    const me = book.people.find((p) => p.id === id);
    if (!book.splitting) return { ok: false, error: `${event.hostName} isn’t splitting the costs at the moment.` };
    if (!me) return { ok: false, error: `You’re not sharing these costs. Ask ${mid(event.hostName)} to add you.` };
    const r = await work({ eventId: event.id, userId, hostName: event.hostName, access: event.access, book, me, advances, by: { name: friend.name, person: me.id } });
    if (typeof r === "string") return { ok: false, error: r };
    revalidatePath(`/e/${slug}/costs`);
    revalidatePath(`/host/e/${slug}/expenses`);
    return r ?? { ok: true };
  } catch (err) {
    console.error("friends' costs action failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

/** Their own expense, if it is still theirs to change; otherwise why not. */
function own({ book, me, access, hostName }: Ctx, id: string, version?: number) {
  if (!access.add) return `${hostName} has switched adding off.`;
  const e = book.expenses.find((x) => x.id === id);
  if (!e || (version !== undefined && e.version !== version)) return STALE;
  return canChange(e, me.id) ? e : `Only ${e.addedBy === me.id ? "" : `the family that added it, or `}${hostName} can change this one.`;
}

/* ---------- What they paid ---------- */

export async function saveFriendExpense(slug: string, sent: FriendExpense): Promise<Result> {
  return asFriend(slug, async (c) => {
    if (!c.access.add) return `${c.hostName} has switched adding off.`;
    const saved = sent.id === null ? undefined : own(c, sent.id, sent.version);
    if (typeof saved === "string") return saved;
    if (!saved && !c.me.sharing) return `You’re not sharing these costs. Ask ${mid(c.hostName)} to add you.`;
    if (String(sent.title).trim().length > MAX_FRIEND_TITLE) return `Keep what it was to ${MAX_FRIEND_TITLE} characters.`;
    if (sent.split !== "size" && sent.split !== "equal") return "Choose who shares it.";
    const set = saved?.shares.filter((s) => s.set).map((s) => s.person) ?? [];
    if (set.length && (sent.split !== saved!.split || set.some((id) => !sent.who?.includes(id)))) return `${c.hostName} has set some of these shares, so only ${mid(c.hostName)} can change who shares it.`;
    const may = new Set([...c.book.people.filter((p) => p.sharing).map((p) => p.id), ...(saved?.shares ?? []).map((s) => s.person)]);
    if (!Array.isArray(sent.who) || sent.who.some((id) => !may.has(id))) return STALE;
    // In the page's order, so the shares come out as it showed them.
    const who = c.book.people.filter((p) => sent.who.includes(p.id)).map((p) => p.id);
    const r = readExpense(friendDraft({ ...sent, title: String(sent.title), amount: String(sent.amount), who }, c.me.id, todayIst(), saved), c.book, saved, saved?.functionId ? [saved.functionId] : []);
    if (!r.ok) return r.error === "Enter the amount in rupees, for example 1,20,000." ? "Type the amount in rupees." : r.error;
    const id = await store.saveSharedExpense(c.eventId, c.userId, sent.id, sent.version, r.row, c.by, expenseChange(saved, r.row));
    return id === "stale" ? STALE : { ok: true, id };
  });
}

export async function removeFriendExpense(slug: string, id: string, version: number): Promise<Result> {
  return asFriend(slug, async (c) => {
    const e = own(c, id, version);
    if (typeof e === "string") return e;
    if (!(await store.deleteSharedExpense(c.eventId, id, version, c.by, removedText(e, c.book, c.me.id)))) return STALE;
  });
}

/* ---------- The bill ---------- */

type Upload = { ok: true; url: string; path: string } | { ok: false; message: string };

export async function friendBillStart(slug: string, id: string, size: number, type: string): Promise<Upload> {
  const ext = Object.hasOwn(BILL_TYPES, type) ? BILL_TYPES[type] : null;
  if (!ext) return { ok: false, message: "Please choose a PDF, or a JPG, PNG or WebP image." };
  if (size === 0) return { ok: false, message: "That file is empty. Choose another one." };
  if (!(size > 0 && size <= BILL_MAX_BYTES)) return { ok: false, message: "The bill must be under 20 MB." };
  let target: { url: string; path: string } | null = null;
  const r = await asFriend(slug, async (c) => {
    const e = own(c, id);
    if (typeof e === "string") return e;
    target = await billUploadTarget(c.eventId, e.id, ext);
  });
  return r.ok && target ? { ok: true, ...(target as { url: string; path: string }) } : { ok: false, message: r.ok ? STALE : r.error };
}

export async function friendBillDone(slug: string, id: string, path: string): Promise<{ ok: boolean; message: string }> {
  const r = await asFriend(slug, async (c) => {
    const e = own(c, id);
    if (typeof e === "string") return e;
    const prefix = `${c.eventId}/${e.id}/`;
    if (!path.startsWith(prefix) || path.slice(prefix.length).includes("/") || !Object.values(BILL_TYPES).some((x) => path.endsWith(`.${x}`))) return "That upload doesn’t belong to this expense.";
    if (!(await billExists(path))) return "The upload didn’t arrive. Please try again.";
    if (!(await setBill("shared_expenses", c.eventId, e.id, path))) return STALE;
  });
  return r.ok ? { ok: true, message: "Bill attached." } : { ok: false, message: r.error };
}

/* ---------- Paying each other ---------- */

/** "I've paid": nothing counts until the person owed says it arrived. Only an amount the page is asking for now. */
export async function markPaid(slug: string, t: { to: string; amount: number; kind: "settle" | "advance"; method: "upi" | "cash" }): Promise<Result> {
  return asFriend(slug, async ({ eventId, book, me, advances }) => {
    if (t.method !== "upi" && t.method !== "cash") return STALE;
    const to = book.people.find((p) => p.id === t.to);
    const due = !to
      ? null
      : t.kind === "advance"
        ? advances && to.host && book.ask ? askOf(book.ask, me) - advanceFrom(book, me.id) : null
        : (whoPaysWhom(balances(book)).find((x) => x.from === me.id && x.to === t.to)?.amount ?? null);
    if (!to || !due || due <= 0 || due !== t.amount) return STALE;
    if (!(await store.addClaim(eventId, { kind: t.kind === "advance" ? "advance" : "settle", from: me.id, to: to.id, amount: due, method: t.method }))) return "You already marked this as paid.";
  });
}

export async function undoPaid(slug: string, id: string): Promise<Result> {
  return asFriend(slug, ({ eventId, me }) => store.removeClaims(eventId, { id, from: me.id }));
}

export async function answerPaid(slug: string, id: string, arrived: boolean): Promise<Result> {
  return asFriend(slug, async ({ eventId, book, me, by }) => {
    const c = book.claims.find((x) => x.id === id && x.to === me.id);
    if (!c) return STALE;
    if (!arrived) return store.removeClaims(eventId, { id, to: me.id });
    if (!(await store.confirmClaim(eventId, id, me.id, todayIst(), by, arrivedText(book, c)))) return STALE;
  });
}

export async function saveMyUpi(slug: string, upi: string): Promise<Result> {
  return asFriend(slug, ({ eventId, me }) => store.saveUpi(eventId, me.id, String(upi).replace(/\s+/g, " ").trim().slice(0, 100) || null));
}
