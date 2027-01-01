import "server-only";
import { randomUUID } from "node:crypto";
import { isValidDate } from "./events";
import { formatRupees as rs, METHODS, type Method } from "./expenses";
import { arrivedText, canChange, expenseChange, friendDraft, MAX_FRIEND_TITLE, mid, nameIn, removedText, type FriendAccess, type FriendExpense } from "./friends";
import { costsFor } from "./guest";
import { entries } from "./inviteFor";
import { normaliseMobile } from "./guestlist";
import type { HostContext } from "./host";
import {
  advanceFrom,
  askOf,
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
  type AskDraft,
  type Ask,
  type ExpenseDraft,
  type ExpenseRow,
  type Family,
  type OutPick,
  type Person,
  type SharedBook,
  type SharedExpense,
  type SharerDraft,
  type Transfer,
} from "./sharedExpenses";
import { loadContacts } from "./store/contacts";
import { BILL_MAX_BYTES, BILL_TYPES, billExists, billUploadTarget, setBill } from "./store/expenses";
import type { FriendContext } from "./store/friends";
import * as store from "./store/sharedExpenses";
import { todayIst } from "./todo";

// Every change to the expenses of an event that isn't a wedding: the one set of
// rules behind the website's pages and the Android app (src/app/api/app). Each
// works from the book as just read; sums done in a browser or on a phone aren't
// trusted. Callers refresh their own pages.

/** What the person was looking at has changed since: nothing was saved. Each page says so in its own words. */
export const STALE = { ok: false, changed: true } as const;
/** Why not, in words, or STALE. */
type Refusal = string | typeof STALE;
/** Nothing: it is done. */
export type Outcome = Refusal | { ok: true; id?: string } | void;
export const refused = (x: unknown): x is Refusal => typeof x === "string" || x === STALE;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const whole = (v: unknown, least: number) => (Number.isInteger(v) ? Math.min(MAX_FAMILY, Math.max(least, v as number)) : least);

/** For a try that may be a repeat: `same` says a saved expense already is what was sent, `twin` finds one just added. */
export interface Repeat {
  same: (e: SharedExpense, row: ExpenseRow) => boolean;
  twin: (row: ExpenseRow) => SharedExpense | undefined;
}

/* ========== The host: the event's owner only ========== */

export interface HostBook {
  host: HostContext;
  book: SharedBook;
  families: Family[];
  hostId: string;
}

export async function hostBook(host: HostContext): Promise<HostBook | string> {
  if (!host.canManage || host.event.kind === "wedding") return "Only the event’s owner can see and change expenses.";
  const name = await store.loadOwnerName(host.event.id, host.userId);
  const hostId = await store.ensureHost(host.event.id, name);
  const [book, families] = await Promise.all([store.loadBook(host.client, host.event.id), store.loadFamilies(host.client, host.event.id)]);
  return { host, book: withReplies(book, families, name, host.event.inviteFor === "person"), families, hostId };
}

/* ---------- Expenses ---------- */

export async function saveExpense({ host, book, hostId }: HostBook, sent: ExpenseDraft, repeat?: Repeat): Promise<Outcome> {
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
  const old = !!draft.id && (!saved || saved.version !== draft.version);
  if (old && !(saved && repeat)) return STALE;
  const r = readExpense(draft, book, saved, host.functions.map((f) => f.id));
  if (old) return r.ok && repeat!.same(saved!, r.row) ? { ok: true, id: saved!.id } : STALE;
  if (!r.ok) return r.error;
  const twin = draft.id ? undefined : repeat?.twin(r.row);
  if (twin) return { ok: true, id: twin.id };
  const id = await store.saveSharedExpense(host.event.id, host.userId, draft.id, draft.version, r.row, store.THE_HOST, expenseChange(saved, r.row));
  return id === "stale" ? STALE : { ok: true, id };
}

export async function deleteExpense({ host, book }: HostBook, id: string): Promise<Outcome> {
  const e = book.expenses.find((x) => x.id === id);
  if (!e || !(await store.deleteSharedExpense(host.event.id, id, null, store.THE_HOST, removedText(e, book)))) return "That expense was already deleted.";
}

/* ---------- Who's sharing ---------- */

/** Saves who shares the cost. `start` also turns splitting on; `shareOld` shares what is already entered. */
export async function saveSharers({ host, book, families, hostId }: HostBook, sent: SharerDraft[], start: boolean, shareOld: boolean): Promise<Outcome> {
  if (!Array.isArray(sent) || sent.length > MAX_SHARERS * 3) return STALE;
  const people = new Map<string, store.PersonRow>(book.people.map((p) => [p.id, { ...p, ...p.was }]));
  // For one person each, the sizes typed before are kept, and everybody counts as one.
  const one = !!book.one;
  const sizeOf = (p: { size: number }) => (one ? 1 : p.size);
  const contacts = sent.some((r) => !r.id && r.contactId) ? (await loadContacts(host.client)).contacts : [];
  for (const r of sent) {
    const counts = { size: one ? 1 : whole(r.size, 1), nonveg: whole(r.nonveg, 0), sharing: r.sharing === true };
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
      people.set(
        known.id,
        one ? { ...known, nonveg: reply?.coming || counts.nonveg === Math.min(1, known.nonveg) ? known.nonveg : Math.min(1, counts.nonveg), sharing } : { ...known, ...counts, sizeOwn, sharing },
      );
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
      const row = { id: randomUUID(), householdId: family?.id ?? null, contactId: contact?.id ?? null, name, mobile: typeof mobile === "object" ? (mobile?.value ?? null) : mobile, ...counts, sizeOwn: !one && !!family && counts.size !== family.size };
      people.set(row.id, row);
    }
  }
  // Someone unticked before any money was involved is simply off the list.
  const rows = [...people.values()].filter((p) => p.id === hostId || p.sharing || hasMoney(book, p.id) || book.people.some((x) => x.id === p.id && x.out));
  const sharing = rows.filter((p) => p.sharing).sort((a, b) => Number(b.id === hostId) - Number(a.id === hostId) || a.name.localeCompare(b.name));
  if (sharing.length > MAX_SHARERS) return `At most ${MAX_SHARERS} can share the cost.`;
  if (start && sharing.length < 2) return "Tick at least one more name.";
  const share = !start || !shareOld ? [] : book.expenses.filter((e) => e.split === "none").map((e) => {
    const parts = shareOut(e.amount, sharing.map(sizeOf));
    return { id: e.id, version: e.version, shares: sharing.map((p, i) => ({ person: p.id, weight: sizeOf(p), share: parts[i] })) };
  });
  if (!(await store.savePeople(host.event.id, rows, start, share))) return STALE;
  if (start) await store.logChange(host.event.id, store.THE_HOST, `split the costs between ${entries(sharing.length, one)}`);
  else {
    const before = new Map(book.people.filter((p) => p.sharing).map((p) => [p.id, p.size]));
    if (before.size !== sharing.length || sharing.some((p) => before.get(p.id) !== sizeOf(p))) await store.logChange(host.event.id, store.THE_HOST, "changed who shares the costs");
  }
}

export const stopSplitting = ({ host }: HostBook): Promise<Outcome> => store.updateSettings(host.event.id, { splitting: false });

export async function takeOut({ host, book }: HostBook, person: string, pick: OutPick, still: string[]): Promise<Outcome> {
  const p = book.people.find((x) => x.id === person);
  if (!p || p.host || p.out) return STALE;
  if (pick !== "back" && pick !== "keep" && pick !== "some") return "Choose one first.";
  if (!(await store.dropPerson(host.event.id, person, dropOut(book, person, pick, still, balances(book).get(person)!.put)))) return STALE;
  await store.logChange(host.event.id, store.THE_HOST, `took ${p.name} out: they can’t come any more`);
}

/* ---------- Advances ---------- */

export async function saveAsk({ host, book }: HostBook, d: AskDraft, check?: (ask: Ask, asked: { id: string; amount: number | null }[]) => "save" | "same" | "changed"): Promise<Outcome> {
  if (!book.splitting) return STALE;
  if (!["person", "family", "own"].includes(d.mode)) return "Choose how much to ask for.";
  const rate = d.mode === "own" ? null : wholeRupees(d.rate);
  const own = d.people.map((p) => ({ id: p.id, amount: d.mode === "own" ? wholeRupees(p.amount) : null }));
  if (d.mode === "own" && d.people.some((p, i) => p.amount.trim() && own[i].amount === null)) return "Enter the amount in whole rupees.";
  const asked = own.filter((p) => (d.mode !== "own" || p.amount) && book.people.some((x) => x.id === p.id && !x.host && x.sharing));
  if ((d.mode !== "own" && !rate) || !asked.length) return asked.length || d.mode === "own" ? "Enter the amount in whole rupees." : "Tick at least one name.";
  if (d.by && !isValidDate(d.by)) return "Enter the date it is needed by, or leave it blank.";
  // Asking after the event: stay on advances, which would otherwise have closed by themselves.
  const settling = isCollecting({ ...book, settling: null, ask: { mode: d.mode, rate, by: null, why: null, upi: null } }, lastDay(host), todayIst()) ? null : false;
  const ask: Ask = { mode: d.mode, rate, by: d.by || null, why: text(d.why, 80) || null, upi: text(d.upi, 100) || null };
  const then = check?.(ask, asked) ?? "save";
  if (then !== "save") return then === "changed" ? STALE : undefined;
  await store.saveAsk(host.event.id, ask, settling, asked);
}

const lastDay = (host: HostContext) => (host.functions.length ? todayIst(Math.max(...host.functions.map((f) => Date.parse(f.startsAt)))) : null);

export const askSent = ({ host }: HostBook, person: string): Promise<Outcome> => store.markAskSent(host.event.id, person);

export async function addAdvance({ host, book }: HostBook, a: { person: string; amount: string; paidOn: string; method: string }): Promise<Outcome> {
  const amount = wholeRupees(a.amount);
  if (!amount) return "Enter the amount in whole rupees.";
  if (!isValidDate(a.paidOn)) return "Enter the date it came in.";
  if (!METHODS.includes(a.method as Method) || a.method === "card") return "Choose how it came in.";
  if (!book.people.some((p) => p.id === a.person && p.sharing && !p.host)) return STALE;
  await store.addAdvance(host.event.id, { person: a.person, amount, paidOn: a.paidOn, method: a.method as Method });
  // It's in now, so a friend's "I've paid" for it is answered.
  await store.removeClaims(host.event.id, { from: a.person, kind: "advance" });
  await store.logChange(host.event.id, store.THE_HOST, `got ${rs(amount)} in advance from ${book.people.find((p) => p.id === a.person)!.name}`);
}

export async function undoAdvance({ host, book }: HostBook, person: string): Promise<Outcome> {
  await store.removeAdvances(host.event.id, person);
  await store.logChange(host.event.id, store.THE_HOST, `took back that ${book.people.find((p) => p.id === person)?.name ?? "someone"}’s advance is in`);
}

export const settleNow = ({ host }: HostBook, settling: boolean): Promise<Outcome> => store.updateSettings(host.event.id, { settling });

/* ---------- Settling up ---------- */

/** Money one family gave another. Only a payment the page is asking for now, so a second tap adds nothing. */
export async function markPaid({ host, book, hostId }: HostBook, t: Transfer): Promise<Outcome> {
  const b = balances(book);
  const toPay = whoPaysWhom(b).some((x) => x.from === t.from && x.to === t.to && x.amount === t.amount);
  const toGiveBack = t.from === hostId && book.people.some((p) => p.id === t.to && p.out) && t.amount > 0 && stillDue(book, b, t.to) === t.amount;
  if (!toPay && !toGiveBack) return STALE;
  await store.addSharedSettlement(host.event.id, t);
  await store.removeClaims(host.event.id, { from: t.from, to: t.to, kind: "settle" });
  await store.logChange(host.event.id, store.THE_HOST, `marked ${rs(t.amount)} from ${nameIn(book, t.from)} to ${nameIn(book, t.to)} as paid`);
}

export async function undoPaid({ host, book }: HostBook, id: string): Promise<Outcome> {
  const t = book.settlements.find((s) => s.id === id);
  if (!t) return STALE;
  await store.removeSharedSettlement(host.event.id, id);
  await store.logChange(host.event.id, store.THE_HOST, `took back that ${nameIn(book, t.from)} paid ${nameIn(book, t.to)} ${rs(t.amount)}`);
}

/* ---------- What friends say ---------- */

/** A friend's "I've paid": it arrived, or not yet. The host can answer for anyone. */
export async function answerClaim({ host, book }: HostBook, id: string, arrived: boolean): Promise<Outcome> {
  const c = book.claims.find((x) => x.id === id);
  if (!c) return STALE;
  if (!arrived) return store.removeClaims(host.event.id, { id });
  if (!(await store.confirmClaim(host.event.id, id, null, todayIst(), store.THE_HOST, arrivedText(book, c)))) return STALE;
}

/** Where friends pay the host back. */
export const saveHostUpi = ({ host, hostId }: HostBook, upi: string): Promise<Outcome> => store.saveUpi(host.event.id, hostId, text(upi, 100) || null);

/* ========== A signed-in friend ========== */

// Which family they are comes from who is signed in, never from the browser.

export interface FriendBook {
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

export async function friendBook(friend: FriendContext, userId: string): Promise<FriendBook | string> {
  const { event } = friend;
  if (!event.access.costs) return `${event.hostName} has switched the costs off.`;
  const { book, me: id, advances } = await costsFor(friend);
  const me = book.people.find((p) => p.id === id);
  if (!book.splitting) return `${event.hostName} isn’t splitting the costs at the moment.`;
  if (!me) return `You’re not sharing these costs. Ask ${mid(event.hostName)} to add you.`;
  return { eventId: event.id, userId, hostName: event.hostName, access: event.access, book, me, advances, by: { name: friend.name, person: me.id } };
}

/** Their own expense, if it is still theirs to change; otherwise why not. */
export function own({ book, me, access, hostName }: FriendBook, id: string, version?: number): SharedExpense | Refusal {
  if (!access.add) return `${hostName} has switched adding off.`;
  const e = book.expenses.find((x) => x.id === id);
  if (!e || (version !== undefined && e.version !== version)) return STALE;
  return canChange(e, me.id) ? e : `Only ${e.addedBy === me.id ? "" : `the family that added it, or `}${hostName} can change this one.`;
}

/* ---------- What they paid ---------- */

export async function saveOwnExpense(c: FriendBook, sent: FriendExpense, repeat?: Repeat): Promise<Outcome> {
  if (!c.access.add) return `${c.hostName} has switched adding off.`;
  const old = sent.id !== null && c.book.expenses.find((e) => e.id === sent.id)?.version !== sent.version;
  const saved = sent.id === null ? undefined : own(c, sent.id, old && repeat ? undefined : sent.version);
  if (refused(saved)) return saved;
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
  if (old) return r.ok && repeat!.same(saved!, r.row) ? { ok: true, id: saved!.id } : STALE;
  if (!r.ok) return r.error === "Enter the amount in rupees, for example 1,20,000." ? "Type the amount in rupees." : r.error;
  const twin = sent.id ? undefined : repeat?.twin(r.row);
  if (twin) return { ok: true, id: twin.id };
  const id = await store.saveSharedExpense(c.eventId, c.userId, sent.id, sent.version, r.row, c.by, expenseChange(saved, r.row));
  return id === "stale" ? STALE : { ok: true, id };
}

export async function removeOwnExpense(c: FriendBook, id: string, version: number): Promise<Outcome> {
  const e = own(c, id, version);
  if (refused(e)) return e;
  if (!(await store.deleteSharedExpense(c.eventId, id, version, c.by, removedText(e, c.book, c.me.id)))) return STALE;
}

/* ---------- Paying each other ---------- */

/** "I've paid": nothing counts until the person owed says it arrived. Only an amount the page is asking for now. */
export async function sayPaid({ eventId, book, me, advances }: FriendBook, t: { to: string; amount: number; kind: "settle" | "advance"; method: "upi" | "cash" }): Promise<Outcome> {
  if (t.method !== "upi" && t.method !== "cash") return STALE;
  const to = book.people.find((p) => p.id === t.to);
  const due = !to
    ? null
    : t.kind === "advance"
      ? advances && to.host && book.ask ? askOf(book.ask, me) - advanceFrom(book, me.id) : null
      : (whoPaysWhom(balances(book)).find((x) => x.from === me.id && x.to === t.to)?.amount ?? null);
  if (!to || !due || due <= 0 || due !== t.amount) return STALE;
  if (!(await store.addClaim(eventId, { kind: t.kind === "advance" ? "advance" : "settle", from: me.id, to: to.id, amount: due, method: t.method }))) return "You already marked this as paid.";
}

export const unsayPaid = ({ eventId, me }: FriendBook, id: string): Promise<Outcome> => store.removeClaims(eventId, { id, from: me.id });

export async function answerOwnClaim({ eventId, book, me, by }: FriendBook, id: string, arrived: boolean): Promise<Outcome> {
  const c = book.claims.find((x) => x.id === id && x.to === me.id);
  if (!c) return STALE;
  if (!arrived) return store.removeClaims(eventId, { id, to: me.id });
  if (!(await store.confirmClaim(eventId, id, me.id, todayIst(), by, arrivedText(book, c)))) return STALE;
}

export const saveOwnUpi = ({ eventId, me }: FriendBook, upi: string): Promise<Outcome> => store.saveUpi(eventId, me.id, String(upi).replace(/\s+/g, " ").trim().slice(0, 100) || null);

/* ========== Bills ========== */

// The file goes straight to private storage through a one-time link, then is
// recorded. Callers have checked that the expense is theirs to change.

export async function startBill(eventId: string, expense: string, size: number, type: string): Promise<{ url: string; path: string } | string> {
  const ext = Object.hasOwn(BILL_TYPES, type) ? BILL_TYPES[type] : null;
  if (!ext) return "Please choose a PDF, or a JPG, PNG or WebP image.";
  if (size === 0) return "That file is empty. Choose another one.";
  if (!(size > 0 && size <= BILL_MAX_BYTES)) return "The bill must be under 20 MB.";
  return billUploadTarget(eventId, expense, ext);
}

export async function attachBill(eventId: string, expense: string, path: string): Promise<Outcome> {
  const prefix = `${eventId}/${expense}/`;
  if (!path.startsWith(prefix) || path.slice(prefix.length).includes("/") || !Object.values(BILL_TYPES).some((x) => path.endsWith(`.${x}`))) return "That upload doesn’t belong to this expense.";
  if (!(await billExists(path))) return "The upload didn’t arrive. Please try again.";
  if (!(await setBill("shared_expenses", eventId, expense, path))) return STALE;
}
