"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { formatRupees as rs, METHODS, type Method } from "@/lib/expenses";
import { isValidDate } from "@/lib/events";
import { normaliseMobile } from "@/lib/guestlist";
import { hostGate, type HostContext } from "@/lib/host";
import {
  balances,
  dropOut,
  hasMoney,
  isCollecting,
  MAX_FAMILY,
  MAX_SHARERS,
  NEW_HOST,
  readExpense,
  shareOut,
  stillDue,
  wholeRupees,
  whoPaysWhom,
  withReplies,
  type AskMode,
  type ExpenseDraft,
  type Family,
  type OutPick,
  type SharedBook,
  type SharerDraft,
  type Transfer,
} from "@/lib/sharedExpenses";
import { arrivedText, expenseChange, nameIn, removedText } from "@/lib/friends";
import { loadContacts } from "@/lib/store/contacts";
import * as store from "@/lib/store/sharedExpenses";
import { todayIst } from "@/lib/todo";

// Expenses of every event that isn't a wedding: the owner only. Each action
// reads the book again and works from that; the browser's sums aren't trusted.

export type Result = { ok: true; id?: string } | { ok: false; error: string };

const STALE = "This changed a moment ago. Reload the page and look again.";
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const whole = (v: unknown, least: number) => (Number.isInteger(v) ? Math.min(MAX_FAMILY, Math.max(least, v as number)) : least);

interface Ctx {
  host: HostContext;
  book: SharedBook;
  families: Family[];
  hostId: string;
}

/** Checks the owner, loads the book, runs `work` and refreshes the page. */
async function asOwner(slug: string, work: (c: Ctx) => Promise<string | Result | void>): Promise<Result> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, error: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  const { host } = gate;
  if (!host.canManage || host.event.kind === "wedding") return { ok: false, error: "Only the event’s owner can see and change expenses." };
  try {
    const name = await store.loadOwnerName(host.event.id, host.userId);
    const hostId = await store.ensureHost(host.event.id, name);
    const [book, families] = await Promise.all([store.loadBook(host.client, host.event.id), store.loadFamilies(host.client, host.event.id)]);
    const r = await work({ host, book: withReplies(book, families, name), families, hostId });
    if (typeof r === "string") return { ok: false, error: r };
    revalidatePath(`/host/e/${slug}/expenses`);
    return r ?? { ok: true };
  } catch (err) {
    console.error("shared expenses action failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

/* ---------- Expenses ---------- */

export async function saveSharedExpenseAction(slug: string, sent: ExpenseDraft): Promise<Result> {
  return asOwner(slug, async ({ host, book, hostId }) => {
    const real = (id: string) => (id === NEW_HOST ? hostId : id);
    const theirs = <T,>(by: Record<string, T>) => Object.fromEntries(Object.entries(by).map(([id, v]) => [real(id), v]));
    const draft: ExpenseDraft = {
      ...sent,
      payments: sent.payments.slice(0, 100).map((p) => ({ ...p, by: real(p.by) })),
      who: sent.who.map(real),
      heads: theirs(sent.heads),
      set: theirs(sent.set),
      exact: theirs(sent.exact),
    };
    const saved = draft.id ? book.expenses.find((e) => e.id === draft.id) : undefined;
    if (draft.id && (!saved || saved.version !== draft.version)) return STALE;
    const r = readExpense(draft, book, saved, host.functions.map((f) => f.id));
    if (!r.ok) return r.error;
    const id = await store.saveSharedExpense(host.event.id, host.userId, draft.id, draft.version, r.row, store.THE_HOST, expenseChange(saved, r.row));
    return id === "stale" ? STALE : { ok: true, id };
  });
}

export async function deleteSharedExpenseAction(slug: string, id: string): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    const e = book.expenses.find((x) => x.id === id);
    if (!e || !(await store.deleteSharedExpense(host.event.id, id, null, store.THE_HOST, removedText(e, book)))) return "That expense was already deleted.";
  });
}

/* ---------- Who's sharing ---------- */

/** Saves who shares the cost. `start` also turns splitting on; `shareOld` shares what is already entered. */
export async function saveSharersAction(slug: string, sent: SharerDraft[], start: boolean, shareOld: boolean): Promise<Result> {
  return asOwner(slug, async ({ host, book, families, hostId }) => {
    if (!Array.isArray(sent) || sent.length > MAX_SHARERS * 3) return STALE;
    const people = new Map<string, store.PersonRow>(book.people.map((p) => [p.id, p]));
    const contacts = sent.some((r) => !r.id && r.contactId) ? (await loadContacts(host.client)).contacts : [];
    for (const r of sent) {
      const counts = { size: whole(r.size, 1), nonveg: whole(r.nonveg, 0), sharing: r.sharing === true };
      const id = r.id === NEW_HOST ? hostId : r.id;
      const known = id
        ? people.get(id)
        : [...people.values()].find((p) => (r.householdId ? p.householdId === r.householdId : r.contactId ? p.contactId === r.contactId : false));
      if (known) {
        const sharing = known.id === hostId || counts.sharing;
        if (known.sharing && !sharing && hasMoney(book, known.id)) return `${known.name} has money in this event. Use Can’t come instead.`;
        // A size follows the family's reply until the host picks another one.
        const reply = families.find((f) => f.id === known.householdId);
        const sizeOwn = reply ? counts.size !== reply.size : known.sizeOwn || counts.size !== known.size;
        people.set(known.id, { ...known, ...counts, sizeOwn, sharing });
      } else if (id) return STALE;
      else if (!counts.sharing) continue;
      else {
        const family = r.householdId ? families.find((f) => f.id === r.householdId) : undefined;
        const contact = r.contactId ? contacts.find((c) => c.id === r.contactId) : undefined;
        if ((r.householdId && !family) || (r.contactId && !contact)) return STALE;
        const mobile = family?.mobile ?? contact?.mobile ?? normaliseMobile(String(r.mobile ?? ""));
        if (mobile && typeof mobile === "object" && !mobile.ok) return `The mobile for ${text(r.name, 120)} doesn’t look right.`;
        const name = family?.name ?? contact?.nameEn ?? text(r.name, 120);
        if (!name) return "Type a name.";
        const row = { id: randomUUID(), householdId: family?.id ?? null, contactId: contact?.id ?? null, name, mobile: typeof mobile === "object" ? (mobile?.value ?? null) : mobile, ...counts, sizeOwn: !!family && counts.size !== family.size };
        people.set(row.id, row);
      }
    }
    // Someone unticked before any money was involved is simply off the list.
    const rows = [...people.values()].filter((p) => p.id === hostId || p.sharing || hasMoney(book, p.id) || book.people.some((x) => x.id === p.id && x.out));
    const sharing = rows.filter((p) => p.sharing).sort((a, b) => Number(b.id === hostId) - Number(a.id === hostId) || a.name.localeCompare(b.name));
    if (sharing.length > MAX_SHARERS) return `At most ${MAX_SHARERS} families can share the cost.`;
    if (start && sharing.length < 2) return "Tick at least one more family.";
    const share = !start || !shareOld ? [] : book.expenses.filter((e) => e.split === "none").map((e) => {
      const parts = shareOut(e.amount, sharing.map((p) => p.size));
      return { id: e.id, version: e.version, shares: sharing.map((p, i) => ({ person: p.id, weight: p.size, share: parts[i] })) };
    });
    if (!(await store.savePeople(host.event.id, rows, start, share))) return STALE;
    if (start) await store.logChange(host.event.id, store.THE_HOST, `split the costs between ${sharing.length} families`);
    else {
      const before = new Map(book.people.filter((p) => p.sharing).map((p) => [p.id, p.size]));
      if (before.size !== sharing.length || sharing.some((p) => before.get(p.id) !== p.size)) await store.logChange(host.event.id, store.THE_HOST, "changed who shares the costs");
    }
  });
}

export async function stopSplittingAction(slug: string): Promise<Result> {
  return asOwner(slug, ({ host }) => store.updateSettings(host.event.id, { splitting: false }));
}

export async function dropOutAction(slug: string, person: string, pick: OutPick, still: string[]): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    const p = book.people.find((x) => x.id === person);
    if (!p || p.host || p.out) return STALE;
    if (pick !== "back" && pick !== "keep" && pick !== "some") return "Choose one first.";
    if (!(await store.dropPerson(host.event.id, person, dropOut(book, person, pick, still, balances(book).get(person)!.put)))) return STALE;
    await store.logChange(host.event.id, store.THE_HOST, `took ${p.name} out: they can’t come any more`);
  });
}

export interface SharerContact {
  id: string;
  name: string;
  mobile: string | null;
  location: string | null;
  count: number | null;
  groupIds: string[];
}

/** The host's own contacts, for Add someone else. */
export async function contactsToShare(slug: string): Promise<{ ok: true; contacts: SharerContact[]; groups: { id: string; name: string }[] } | { ok: false; error: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok || !gate.host.canManage) return { ok: false, error: "Please sign in again." };
  try {
    const { contacts, groups } = await loadContacts(gate.host.client);
    return { ok: true, groups, contacts: contacts.map((c) => ({ id: c.id, name: c.nameEn, mobile: c.mobile, location: c.location, count: c.guestCount, groupIds: c.groupIds })) };
  } catch (err) {
    console.error("contacts not loaded", err);
    return { ok: false, error: "Couldn’t load your contacts. Try again." };
  }
}

/* ---------- Advances ---------- */

export interface AskDraft {
  mode: AskMode;
  rate: string;
  by: string;
  why: string;
  upi: string;
  /** Who is asked, with their own amount for "Different amounts". */
  people: { id: string; amount: string }[];
}

export async function saveAskAction(slug: string, d: AskDraft): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    if (!book.splitting) return STALE;
    if (!["person", "family", "own"].includes(d.mode)) return "Choose how much to ask for.";
    const rate = d.mode === "own" ? null : wholeRupees(d.rate);
    const own = d.people.map((p) => ({ id: p.id, amount: d.mode === "own" ? wholeRupees(p.amount) : null }));
    if (d.mode === "own" && d.people.some((p, i) => p.amount.trim() && own[i].amount === null)) return "Enter the amount in whole rupees.";
    const asked = own.filter((p) => (d.mode !== "own" || p.amount) && book.people.some((x) => x.id === p.id && !x.host && x.sharing));
    if ((d.mode !== "own" && !rate) || !asked.length) return asked.length || d.mode === "own" ? "Enter the amount in whole rupees." : "Tick at least one family.";
    if (d.by && !isValidDate(d.by)) return "Enter the date it is needed by, or leave it blank.";
    // Asking after the event: stay on advances, which would otherwise have closed by themselves.
    const settling = isCollecting({ ...book, settling: null, ask: { mode: d.mode, rate, by: null, why: null, upi: null } }, lastDay(host), todayIst()) ? null : false;
    await store.saveAsk(host.event.id, { mode: d.mode, rate, by: d.by || null, why: text(d.why, 80) || null, upi: text(d.upi, 100) || null }, settling, asked);
  });
}

const lastDay = (host: HostContext) => (host.functions.length ? todayIst(Math.max(...host.functions.map((f) => Date.parse(f.startsAt)))) : null);

export async function askSentAction(slug: string, person: string): Promise<Result> {
  return asOwner(slug, ({ host }) => store.markAskSent(host.event.id, person));
}

export async function addAdvanceAction(slug: string, a: { person: string; amount: string; paidOn: string; method: string }): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    const amount = wholeRupees(a.amount);
    if (!amount) return "Enter the amount in whole rupees.";
    if (!isValidDate(a.paidOn)) return "Enter the date it came in.";
    if (!METHODS.includes(a.method as Method) || a.method === "card") return "Choose how it came in.";
    if (!book.people.some((p) => p.id === a.person && p.sharing && !p.host)) return STALE;
    await store.addAdvance(host.event.id, { person: a.person, amount, paidOn: a.paidOn, method: a.method as Method });
    // It's in now, so a friend's "I've paid" for it is answered.
    await store.removeClaims(host.event.id, { from: a.person, kind: "advance" });
    await store.logChange(host.event.id, store.THE_HOST, `got ${rs(amount)} in advance from ${book.people.find((p) => p.id === a.person)!.name}`);
  });
}

export async function undoAdvanceAction(slug: string, person: string): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    await store.removeAdvances(host.event.id, person);
    await store.logChange(host.event.id, store.THE_HOST, `took back that ${book.people.find((p) => p.id === person)?.name ?? "someone"}’s advance is in`);
  });
}

export async function settleNowAction(slug: string, settling: boolean): Promise<Result> {
  return asOwner(slug, ({ host }) => store.updateSettings(host.event.id, { settling }));
}

/* ---------- Settling up ---------- */

/** Money one family gave another. Only a payment the page is asking for now, so a second tap adds nothing. */
export async function markPaidAction(slug: string, t: Transfer): Promise<Result> {
  return asOwner(slug, async ({ host, book, hostId }) => {
    const b = balances(book);
    const toPay = whoPaysWhom(b).some((x) => x.from === t.from && x.to === t.to && x.amount === t.amount);
    const toGiveBack = t.from === hostId && book.people.some((p) => p.id === t.to && p.out) && t.amount > 0 && stillDue(book, b, t.to) === t.amount;
    if (!toPay && !toGiveBack) return STALE;
    await store.addSharedSettlement(host.event.id, t);
    await store.removeClaims(host.event.id, { from: t.from, to: t.to, kind: "settle" });
    await store.logChange(host.event.id, store.THE_HOST, `marked ${rs(t.amount)} from ${nameIn(book, t.from)} to ${nameIn(book, t.to)} as paid`);
  });
}

export async function undoPaidAction(slug: string, id: string): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    const t = book.settlements.find((s) => s.id === id);
    if (!t) return STALE;
    await store.removeSharedSettlement(host.event.id, id);
    await store.logChange(host.event.id, store.THE_HOST, `took back that ${nameIn(book, t.from)} paid ${nameIn(book, t.to)} ${rs(t.amount)}`);
  });
}

/* ---------- What friends say ---------- */

/** A friend's "I've paid": it arrived, or not yet. The host can answer for anyone. */
export async function answerClaimAction(slug: string, id: string, arrived: boolean): Promise<Result> {
  return asOwner(slug, async ({ host, book }) => {
    const c = book.claims.find((x) => x.id === id);
    if (!c) return STALE;
    if (!arrived) return store.removeClaims(host.event.id, { id });
    if (!(await store.confirmClaim(host.event.id, id, null, todayIst(), store.THE_HOST, arrivedText(book, c)))) return STALE;
  });
}

/** Where friends pay the host back. */
export async function saveHostUpiAction(slug: string, upi: string): Promise<Result> {
  return asOwner(slug, ({ host, hostId }) => store.saveUpi(host.event.id, hostId, text(upi, 100) || null));
}

/** The host has seen what friends added. Doesn't refresh the page, so New stays until the next visit. */
export async function seenAction(slug: string): Promise<void> {
  const gate = await hostGate(slug);
  if (gate.ok && gate.host.canManage && gate.host.event.kind !== "wedding") await store.updateSettings(gate.host.event.id, { seen_at: new Date().toISOString() });
}
