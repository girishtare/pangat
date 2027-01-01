// Expenses on every event that isn't a wedding (owner, 31 Dec): one list of
// costs and, when the host turns it on, shared between families, with advances.
// Rules: docs/features/shared-expenses/shared-expenses-brief.md. A wedding keeps
// its own bride's side / groom's side page (expenses.ts).
//
// All money is whole paise and always whole rupees (a multiple of 100). Pure
// logic, used by the pages and the server alike.

import { formatRupees, MAX_PAISE, METHODS, parseRupees, readPricing, type Method, type Pricing, type PricingText } from "./expenses";
import { isValidDate } from "./events";
import { dayMonth } from "./when";

export const SHARED_SPLITS = ["size", "equal", "veg", "exact", "none"] as const;
export type SharedSplit = (typeof SHARED_SPLITS)[number];
export const SPLIT_NAME: Record<SharedSplit, string> = {
  size: "Equally per person",
  equal: "Equally per family",
  veg: "Non-veg only",
  exact: "Exact amounts",
  none: "Don’t split",
};
export const SPLIT_HINT: Record<SharedSplit, string> = {
  size: "Everyone counts the same, so a family of 4 pays for 4.",
  equal: "Every family pays the same, whatever its size.",
  veg: "Shared by how many in each family eat non-veg.",
  exact: "Type what each family pays.",
  none: "Whoever paid keeps this cost. It counts in the event’s total, and nobody else is asked for it.",
};
/** An event whose invitations are each for one person: per person and per family are one choice. */
const ONE_NAME: Partial<Record<SharedSplit, string>> = { size: "Equally" };
const ONE_HINT: Partial<Record<SharedSplit, string>> = {
  size: "Everyone pays the same.",
  equal: "Every family pays the same, whatever its size. From before each invitation was for one person.",
  veg: "Shared by the guests who eat non-veg.",
  exact: "Type what each guest pays, for example when someone pays for two.",
};
export const splitName = (split: SharedSplit, one = false): string => (one && ONE_NAME[split]) || SPLIT_NAME[split];
export const splitHint = (split: SharedSplit, one = false): string => (one && ONE_HINT[split]) || SPLIT_HINT[split];
/** Saved while everybody in it counted as one, so its shares are equal; older ones may hold whole families. */
export const allOne = (e: Pick<SharedExpense, "shares"> | undefined): boolean => !e || e.shares.every((s) => s.weight <= 1);
/** In the list and in Excel. */
export const splitShort = (e: Pick<SharedExpense, "split" | "shares">, one = false): string => (one && e.split === "size" && allOne(e) ? ONE_NAME.size! : SPLIT_SHORT[e.split]);
/** The ways to split a new expense, or one saved with `now`. */
export const splitKinds = (asksVeg: boolean, one: boolean, now?: SharedSplit): SharedSplit[] =>
  SHARED_SPLITS.filter((k) => k === now || ((k !== "veg" || asksVeg) && (k !== "equal" || !one)));
/** In the list. */
export const SPLIT_SHORT: Record<SharedSplit, string> = { ...SPLIT_NAME, none: "Not split" };

export const SHARED_CATEGORIES = ["food", "venue", "travel", "decor", "other"] as const;
export type SharedCategory = (typeof SHARED_CATEGORIES)[number];
export const SHARED_CATEGORY_LABEL: Record<SharedCategory, string> = {
  food: "Food and drink",
  venue: "Venue and stay",
  travel: "Travel",
  decor: "Decoration",
  other: "Other",
};

export const MAX_FAMILY = 30;
export const MAX_SHARERS = 200;

/** Someone sharing the cost: usually a family that said yes, but not always. */
export interface Person {
  id: string;
  /** The event's owner. */
  host: boolean;
  householdId: string | null;
  contactId: string | null;
  name: string;
  mobile: string | null;
  /** How many people they pay for: what their reply says, unless the host chose it (`sizeOwn`). */
  size: number;
  sizeOwn?: boolean;
  /** How many of those eat non-veg. */
  nonveg: number;
  /** What is saved, when each invitation is for one person and the counts above are held at 1. */
  was?: Pick<Person, "size" | "sizeOwn" | "nonveg">;
  /** Ticked in Who's sharing: in every new expense to start with. */
  sharing: boolean;
  /** Dropped out after money was involved. */
  out: boolean;
  /** What they had put in and the host keeps towards the costs. */
  kept: number;
  asked: boolean;
  /** With "Different amounts": what they were asked for. */
  askOwn: number | null;
  /** The request has been sent, so the button says Remind. */
  askSent: boolean;
  /** Where to pay them back; only shown to someone who owes them. */
  upi: string | null;
}

export interface SharedPayment {
  by: string;
  amount: number;
  paidOn: string; // YYYY-MM-DD
  method: Method;
}

/** One family's part of an expense, kept as saved. */
export interface Share {
  person: string;
  /** The family size or non-veg count used then; 1 for each family, 0 with exact amounts. */
  weight: number;
  share: number;
  /** The host typed it over; the others share the rest. */
  set?: boolean;
}

export interface SharedExpense {
  id: string;
  version: number;
  title: string;
  vendor: string | null;
  functionId: string | null;
  category: SharedCategory;
  /** What is to be paid: after the discount, with GST. */
  amount: number;
  pricing: Pricing | null;
  split: SharedSplit;
  dueDate: string | null;
  billPath: string | null;
  notes: string | null;
  createdAt: string;
  /** The family that added it from their own sign-in; null: the host. */
  addedBy: string | null;
  payments: SharedPayment[];
  shares: Share[];
}

export interface Advance {
  person: string;
  amount: number;
  paidOn: string;
  method: Method;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

export interface SharedSettlement extends Transfer {
  id: string;
}

/** "I've paid", waiting for the person owed to say it arrived. Counts for nothing until then. */
export interface Claim extends Transfer {
  id: string;
  kind: "settle" | "advance";
  method: "upi" | "cash";
}

/** A line in Changes. `by` null: the host. */
export interface Change {
  id: string;
  by: string | null;
  what: string;
  at: string;
}

export type AskMode = "person" | "family" | "own";
export interface Ask {
  mode: AskMode;
  /** Per person or per family; null for different amounts. */
  rate: number | null;
  by: string | null;
  why: string | null;
  upi: string | null;
}

export interface SharedBook {
  /** Each invitation is for one person: everybody counts as one, and "family" is "guest". */
  one?: boolean;
  splitting: boolean;
  ask: Ask | null;
  /** The host's own choice; null: settling up opens by itself the day after the event. */
  settling: boolean | null;
  people: Person[];
  expenses: SharedExpense[];
  advances: Advance[];
  settlements: SharedSettlement[];
  claims: Claim[];
  /** Newest first. */
  changes: Change[];
  /** When the host last looked at the page. */
  seenAt: string | null;
}

export const EMPTY_BOOK: SharedBook = { splitting: false, ask: null, settling: null, people: [], expenses: [], advances: [], settlements: [], claims: [], changes: [], seenAt: null };

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/* ---------- Sharing an amount ---------- */

/**
 * `amount` (paise, whole rupees) shared by weight: each share rounded down to
 * the rupee, then the spare rupees go one each to the largest leftover
 * fractions, ties in list order. Always adds up. All zero without any weight.
 */
export function shareOut(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, w) => a + BigInt(w), 0n);
  if (total === 0n) return weights.map(() => 0);
  const rupees = BigInt(Math.round(amount / 100));
  const out = weights.map((w) => Number((rupees * BigInt(w)) / total));
  let spare = Number(rupees) - sum(out);
  weights
    .map((w, i) => ({ i, rest: (rupees * BigInt(w)) % total }))
    .sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest < b.rest ? 1 : -1))
    .forEach(({ i }) => {
      if (spare > 0) {
        out[i]++;
        spare--;
      }
    });
  return out.map((r) => r * 100);
}

export const paidOf = (e: Pick<SharedExpense, "payments">): number => sum(e.payments.map((p) => p.amount));
export const dueOf = (e: Pick<SharedExpense, "payments" | "amount">): number => e.amount - paidOf(e);

/** How many of a family count in this kind of split, before the host changes it on one expense. */
export const usualCount = (split: SharedSplit, p?: Pick<Person, "size" | "nonveg">): number => (split === "equal" ? 1 : ((split === "veg" ? p?.nonveg : p?.size) ?? 0));

/** `amount` shared by weight between those without a set share, after the set ones. Adds up only if the set ones leave room. */
export function shareRest(amount: number, parts: { weight: number; set: number | null }[]): number[] {
  const left = amount - sum(parts.map((p) => p.set ?? 0));
  const rest = shareOut(Math.max(0, left), parts.map((p) => (p.set === null ? p.weight : 0)));
  return parts.map((p, i) => p.set ?? rest[i]);
}

/** Saved shares for a new amount, or for fewer families. Set shares stay as they are where they still fit; otherwise all change in proportion. */
export function reshare(amount: number, shares: Share[], split: SharedSplit): Share[] {
  if (split !== "exact") {
    const out = shareRest(amount, shares.map((s) => ({ weight: s.weight, set: s.set ? s.share : null })));
    if (sum(out) === amount) return shares.map((s, i) => ({ ...s, share: out[i] }));
  }
  const out = shareOut(amount, shares.map((s) => s.share));
  return shares.map((s, i) => ({ ...s, share: out[i], set: split !== "exact" }));
}

/** An amount in whole rupees, from what was typed; null when it isn't one. Blank is null too. */
export function wholeRupees(raw: unknown): number | null {
  const r = parseRupees(raw);
  return r.ok && r.paise !== null && r.paise % 100 === 0 && r.paise <= MAX_PAISE ? r.paise : null;
}

/** "₹500 still to share out", "₹500 too much", or null when exact amounts add up. */
export function exactGap(amount: number, shares: number[]): string | null {
  const gap = amount - sum(shares);
  return gap === 0 ? null : gap > 0 ? `${formatRupees(gap)} still to share out` : `${formatRupees(-gap)} too much`;
}

/** Why these shares can't be saved, or null. */
export function shareProblem(split: SharedSplit, amount: number, shares: Share[]): string | null {
  if (split === "none") return null;
  if (!shares.length) return "Tick at least one name.";
  const gap = exactGap(amount, shares.map((s) => s.share));
  if (!gap) return null;
  if (split === "veg" && shares.every((s) => !s.set && s.weight === 0)) return "Nobody ticked eats non-veg.";
  return amount < sum(shares.map((s) => s.share)) ? `${gap}. Lower a share.` : `${gap}.`;
}

/** What each person or family pays of what the set shares leave: "₹600", "about ₹543"; null when nobody shares by weight. */
export function perHead(split: SharedSplit, amount: number, shares: Share[]): { each: string; heads: number } | null {
  if (split === "none" || split === "exact") return null;
  const heads = sum(shares.map((s) => (s.set ? 0 : s.weight)));
  const left = amount - sum(shares.map((s) => (s.set ? s.share : 0)));
  if (!heads || left < 0) return null;
  return { each: `${left % (heads * 100) ? "about " : ""}${formatRupees(Math.round(left / heads / 100) * 100)}`, heads };
}

/** After "Split equally per person": ", ₹600 each.", or what the others pay when some shares were typed in. */
export function splitRest(split: SharedSplit, amount: number, shares: Share[]): string {
  const per = perHead(split, amount, shares);
  if (!per) return ".";
  return shares.some((s) => s.set) ? `, with some amounts set by hand. ${shareSummary(split, amount, shares)}` : `, ${per.each} each.`;
}

/** Under the shares: "₹600 a person, 14 people.", "The other 10 people pay ₹540 each." */
export function shareSummary(split: SharedSplit, amount: number, shares: Share[]): string {
  const per = perHead(split, amount, shares);
  if (!per) return `It adds up to ${formatRupees(amount)}.`;
  const [one, more] = split === "equal" ? ["family", "families"] : split === "veg" ? ["non-veg eater", "non-veg eaters"] : ["person", "people"];
  const who = `${per.heads} ${per.heads === 1 ? one : more}`;
  if (shares.some((s) => s.set)) return `The other ${who} ${per.heads === 1 ? `pays ${per.each}.` : `pay ${per.each} each.`}`;
  return `${per.each.replace(/^a/, "A")}${split === "equal" ? " a family" : split === "veg" ? " each" : " a person"}, ${who}.`;
}

/* ---------- Who owes whom ---------- */

export interface Balance {
  /** Share of what has been paid so far. */
  share: number;
  /** Share of everything entered, paid or not. */
  full: number;
  /** Paid to vendors on shared expenses. */
  paid: number;
  /** `paid` plus advances given; for the host, less advances held. */
  put: number;
  /** put + settlements made − received − share. Positive: gets money back. */
  balance: number;
}

/**
 * Only money already paid counts. An advance is money given to the host, not a
 * cost. Balances always add up to zero.
 */
export function balances(book: SharedBook): Map<string, Balance> {
  const b = new Map<string, Balance>(book.people.map((p) => [p.id, { share: 0, full: 0, paid: 0, put: 0, balance: 0 }]));
  const of = (id: string) => b.get(id) ?? { share: 0, full: 0, paid: 0, put: 0, balance: 0 };
  for (const e of book.expenses) {
    if (e.split === "none") continue;
    for (const p of e.payments) of(p.by).paid += p.amount;
    const paid = shareOut(paidOf(e), e.shares.map((s) => s.share));
    e.shares.forEach((s, i) => {
      of(s.person).full += s.share;
      of(s.person).share += paid[i];
    });
  }
  // Money kept from someone who dropped out: their share is what they put in, taken off everyone else's.
  const sharing = book.people.filter((p) => p.sharing);
  for (const k of book.people) {
    if (!k.kept || !sharing.length) continue;
    const cut = shareOut(k.kept, sharing.map((p) => p.size));
    for (const f of ["share", "full"] as const) {
      of(k.id)[f] += k.kept;
      sharing.forEach((p, i) => (of(p.id)[f] -= cut[i]));
    }
  }
  const host = book.people.find((p) => p.host);
  for (const x of b.values()) x.put = x.paid;
  for (const a of book.advances) {
    of(a.person).put += a.amount;
    if (host) of(host.id).put -= a.amount;
  }
  for (const x of b.values()) x.balance = x.put - x.share;
  for (const s of book.settlements) {
    of(s.from).balance += s.amount;
    of(s.to).balance -= s.amount;
  }
  return b;
}

/**
 * Payments that settle everything: whoever owes most pays whoever is owed
 * most, and again. Short, though not always the shortest possible.
 */
export function whoPaysWhom(b: Map<string, Balance>): Transfer[] {
  const left = [...b].map(([id, x]) => ({ id, v: x.balance }));
  const out: Transfer[] = [];
  while (left.length) {
    const owes = left.reduce((a, x) => (x.v < a.v ? x : a));
    const gets = left.reduce((a, x) => (x.v > a.v ? x : a));
    if (owes.v >= 0 || gets.v <= 0) break;
    const amount = Math.min(-owes.v, gets.v);
    out.push({ from: owes.id, to: gets.id, amount });
    owes.v += amount;
    gets.v -= amount;
  }
  return out;
}

/* ---------- Advances ---------- */

/** What one family is asked for. */
export function askOf(ask: Ask, p: Pick<Person, "asked" | "askOwn" | "size">): number {
  if (!p.asked) return 0;
  return ask.mode === "own" ? (p.askOwn ?? 0) : (ask.rate ?? 0) * (ask.mode === "person" ? p.size : 1);
}

export const advanceFrom = (book: SharedBook, id: string): number => sum(book.advances.filter((a) => a.person === id).map((a) => a.amount));

/** Settlements the host paid this person, less any they paid. */
const givenBack = (book: SharedBook, hostId: string, id: string): number =>
  sum(book.settlements.filter((s) => s.from === hostId && s.to === id).map((s) => s.amount)) - sum(book.settlements.filter((s) => s.from === id).map((s) => s.amount));

export interface Collecting {
  asked: number;
  /** In from the families still sharing. */
  in: number;
  /** The host's own payments on shared bills. */
  bills: number;
  givenBack: number;
  /** Advances held less bills paid; negative: the host's own money. */
  hand: number;
  dropped: { id: string; due: number }[];
}

export function collecting(book: SharedBook, b: Map<string, Balance>): Collecting {
  const host = book.people.find((p) => p.host);
  const others = book.people.filter((p) => p.sharing && !p.host);
  const paidOut = sum(book.settlements.filter((s) => s.from === host?.id).map((s) => s.amount));
  const received = sum(book.settlements.filter((s) => s.to === host?.id).map((s) => s.amount));
  const bills = host ? b.get(host.id)!.paid : 0;
  return {
    asked: book.ask ? sum(others.map((p) => askOf(book.ask!, p))) : 0,
    in: sum(others.map((p) => advanceFrom(book, p.id))),
    bills,
    givenBack: paidOut,
    hand: sum(book.advances.map((a) => a.amount)) + received - paidOut - bills,
    dropped: book.people.filter((p) => p.out).map((p) => ({ id: p.id, due: stillDue(book, b, p.id) })),
  };
}

/** What the host still owes someone (positive), or they still owe, counting bills not paid yet. */
export function stillDue(book: SharedBook, b: Map<string, Balance>, id: string): number {
  const host = book.people.find((p) => p.host);
  const x = b.get(id);
  return x && host ? x.put - givenBack(book, host.id, id) - x.full : 0;
}

/** Advances first; settling up opens by itself the day after the event, or when the host says. */
export function isCollecting(book: SharedBook, lastDay: string | null, today: string): boolean {
  if (!book.splitting || !book.ask) return false;
  return !(book.settling ?? (lastDay !== null && today > lastDay));
}

/** In a shared expense, a payment, an advance or a settlement: can't just be unticked. */
export function hasMoney(book: SharedBook, id: string): boolean {
  return expensesWith(book, id) > 0 || book.advances.some((a) => a.person === id) || book.settlements.some((s) => s.from === id || s.to === id);
}

export function expensesWith(book: SharedBook, id: string): number {
  return book.expenses.filter((e) => e.split === "none" ? e.payments.some((p) => p.by === id) : e.shares.some((s) => s.person === id) || e.payments.some((p) => p.by === id)).length;
}

/* ---------- Dropping out ---------- */

export type OutPick = "back" | "keep" | "some";

/** The shared expenses someone is in, with their share of each. */
export const sharesOf = (book: SharedBook, id: string) =>
  book.expenses.flatMap((e) => {
    const s = e.split === "none" ? undefined : e.shares.find((x) => x.person === id);
    return s ? [{ expense: e, share: s.share }] : [];
  });

export interface DropOut {
  /** Expenses to save again without them. */
  changes: { id: string; version: number; shares: Share[] }[];
  kept: number;
  /** What they end up paying. */
  share: number;
}

/**
 * Someone can't come any more. The host decides each time (owner, 31 Dec):
 * give it all back, keep it towards the costs, or they pay for `still` only.
 */
export function dropOut(book: SharedBook, id: string, pick: OutPick, still: string[], put: number): DropOut {
  const stays = pick === "some" ? new Set(still) : new Set<string>();
  const mine = sharesOf(book, id);
  const sharing = book.people.filter((p) => p.sharing && p.id !== id);
  const changes = mine
    .filter((m) => !stays.has(m.expense.id))
    .map(({ expense: e }) => {
      const rest = e.shares.filter((s) => s.person !== id);
      let shares = reshare(e.amount, rest, e.split);
      if (sum(shares.map((s) => s.share)) === 0) {
        // They were the only one paying for it: everyone still sharing covers it, by family size.
        const parts = shareOut(e.amount, sharing.map((p) => p.size));
        shares = sharing.map((p, i) => ({ person: p.id, weight: e.split === "exact" ? 0 : p.size, share: parts[i] }));
      }
      return { id: e.id, version: e.version, shares };
    });
  const kept = pick === "keep" ? Math.max(0, put) : 0;
  return { changes, kept, share: pick === "keep" ? kept : sum(mine.filter((m) => stays.has(m.expense.id)).map((m) => m.share)) };
}

/* ---------- Families and what was typed ---------- */

/** A family that has replied, as Who's sharing offers it. */
export interface Family {
  id: string;
  name: string;
  mobile: string | null;
  /** They said yes to at least one function. */
  coming: boolean;
  /** The most people, and the most non-veg eaters, in any one of their replies. */
  size: number;
  nonveg: number;
  /** People per function they said yes to. */
  heads?: Record<string, number>;
}

/** The host's stand-in until the first save makes their row. */
export const NEW_HOST = "host";

/**
 * The book as the page and the server use it: the host is always in it, first,
 * and counts follow the families' latest replies. A size the host chose stays.
 * `one`: each invitation is for one person, so everybody counts as one.
 */
export function withReplies(book: SharedBook, families: Family[], hostName: string, one = false): SharedBook {
  const reply = new Map(families.filter((f) => f.coming).map((f) => [f.id, f]));
  const people = book.people.map((p) => {
    const f = p.householdId ? reply.get(p.householdId) : undefined;
    return p.host ? { ...p, name: hostName } : f ? { ...p, nonveg: f.nonveg, size: p.sizeOwn ? p.size : f.size } : p;
  });
  if (!people.some((p) => p.host)) {
    people.push({
      id: NEW_HOST, host: true, householdId: null, contactId: null, name: hostName, mobile: null, size: 1, nonveg: 0,
      sharing: true, out: false, kept: 0, asked: false, askOwn: null, askSent: false, upi: null,
    });
  }
  people.sort((a, b) => Number(b.host) - Number(a.host) || a.name.localeCompare(b.name));
  if (!one) return { ...book, people };
  return { ...book, one, people: people.map((p) => ({ ...p, was: { size: p.size, sizeOwn: p.sizeOwn, nonveg: p.nonveg }, size: 1, nonveg: Math.min(1, p.nonveg) })) };
}

/** The expense pop-up, as typed. */
export interface ExpenseDraft {
  id: string | null;
  version: number;
  title: string;
  pricing: PricingText;
  payments: { by: string; amount: string; paidOn: string; method: string }[];
  dueDate: string;
  split: string;
  /** Who is in it, in list order. */
  who: string[];
  /** How many each family counts as on this expense; anyone left out counts as usual. */
  heads: Record<string, number>;
  /** Shares the host typed over; the others share the rest. */
  set: Record<string, string>;
  /** What each family pays, with exact amounts. */
  exact: Record<string, string>;
  vendor: string;
  functionId: string;
  category: string;
  notes: string;
}

export interface ExpenseRow {
  title: string;
  amount: number;
  pricing: Pricing | null;
  split: SharedSplit;
  shares: Share[];
  payments: SharedPayment[];
  dueDate: string | null;
  vendor: string | null;
  functionId: string | null;
  category: SharedCategory;
  notes: string | null;
}

/** Each family's part of `amount`, as the pop-up shows it and the server saves it. */
export function draftShares(d: Pick<ExpenseDraft, "split" | "who" | "heads" | "set" | "exact">, amount: number, people: Person[]): Share[] {
  const split = d.split as SharedSplit;
  if (split === "none") return [];
  if (split === "exact") return d.who.map((person) => ({ person, weight: 0, share: wholeRupees(d.exact[person]) ?? 0 }));
  const parts = d.who.map((id) => ({
    weight: (split === "equal" ? null : d.heads[id]) ?? usualCount(split, people.find((p) => p.id === id)),
    set: d.set[id]?.trim() ? (wholeRupees(d.set[id]) ?? 0) : null,
  }));
  const shares = shareRest(amount, parts);
  return d.who.map((person, i) => ({ person, weight: parts[i].weight, share: shares[i], set: parts[i].set !== null }));
}

/** What the host changed on a saved expense, as the forms hold it; nothing once another split is picked. */
export function keptChanges(split: string, saved?: Pick<SharedExpense, "split" | "shares">): Pick<ExpenseDraft, "heads" | "set"> {
  const shares = saved && saved.split === split && split !== "exact" ? saved.shares : [];
  return { heads: Object.fromEntries(shares.map((s) => [s.person, s.weight])), set: Object.fromEntries(shares.filter((s) => s.set).map((s) => [s.person, String(s.share / 100)])) };
}

/** Checks what was typed. `saved`: the expense being edited. */
export function readExpense(d: ExpenseDraft, book: SharedBook, saved: SharedExpense | undefined, functionIds: string[]): { ok: true; row: ExpenseRow } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  const title = d.title.trim();
  if (!title) return no("Say what it was for.");
  if (title.length > 120) return no("Keep what it was for to 120 characters.");
  const priced = readPricing(d.pricing);
  if (!priced.ok) return no(priced.message);
  const b = priced.breakdown;
  if (b.price % 100 || b.discount % 100) return no("Enter whole rupees, without paise.");
  const amount = b.total;

  const known = new Set(book.people.map((p) => p.id));
  const payments: SharedPayment[] = [];
  for (const p of d.payments) {
    const paid = wholeRupees(p.amount);
    if (!paid) return no("Enter each payment in whole rupees, or remove it.");
    if (!isValidDate(p.paidOn)) return no("Enter the date of each payment.");
    if (!known.has(p.by) || !METHODS.includes(p.method as Method)) return no("A payment wasn’t readable. Reload the page and try again.");
    payments.push({ by: p.by, amount: paid, paidOn: p.paidOn, method: p.method as Method });
  }
  const over = sum(payments.map((p) => p.amount)) - amount;
  if (over > 0) return no(`The payments come to ${formatRupees(over)} more than the amount.`);

  let split = d.split as SharedSplit;
  let shares: Share[];
  if (!book.splitting) {
    // The pop-up asks nothing about splitting while it is off: an expense shared before keeps its split.
    split = saved?.split ?? "none";
    shares = amount === saved?.amount ? saved.shares : reshare(amount, saved?.shares ?? [], split);
  } else {
    if (!SHARED_SPLITS.includes(split)) return no("Choose how to split it.");
    if (new Set(d.who).size !== d.who.length || d.who.some((id) => !known.has(id))) return no("Who is in it wasn’t readable. Reload the page and try again.");
    if (split === "exact" && d.who.some((id) => d.exact[id]?.trim() && wholeRupees(d.exact[id]) === null)) return no("Enter each amount in whole rupees.");
    if ((split === "size" || split === "veg") && d.who.some((id) => d.heads[id] !== undefined && !(Number.isInteger(d.heads[id]) && d.heads[id] >= (split === "veg" ? 0 : 1) && d.heads[id] <= MAX_FAMILY))) {
      return no("How many people each family counts as wasn’t readable. Reload the page and try again.");
    }
    if (split !== "exact" && d.who.some((id) => d.set[id]?.trim() && wholeRupees(d.set[id]) === null)) return no("Enter each share in whole rupees.");
    shares = draftShares(d, amount, book.people);
    const wrong = shareProblem(split, amount, shares);
    if (wrong) return no(wrong);
  }

  const vendor = d.vendor.trim() || null;
  if (vendor && vendor.length > 120) return no("Keep the vendor’s name to 120 characters.");
  const notes = d.notes.trim() || null;
  if (notes && notes.length > 500) return no("Keep the notes to 500 characters.");
  if (d.dueDate && !isValidDate(d.dueDate)) return no("Enter the date the rest is due, or leave it blank.");
  if (d.functionId && !functionIds.includes(d.functionId)) return no("Pick a function from the list.");
  if (!SHARED_CATEGORIES.includes(d.category as SharedCategory)) return no("Pick a category.");
  return {
    ok: true,
    row: {
      title, amount, pricing: priced.pricing, split, shares, payments, vendor, notes,
      dueDate: over < 0 ? d.dueDate || null : null,
      functionId: d.functionId || null,
      category: d.category as SharedCategory,
    },
  };
}

/** One row of Who's sharing, as sent. A new one has no `id` but a family, a contact or a name. */
export interface SharerDraft {
  id?: string;
  householdId?: string;
  contactId?: string;
  name?: string;
  mobile?: string;
  size: number;
  nonveg: number;
  sharing: boolean;
}

/** Ask for an advance, as typed. */
export interface AskDraft {
  mode: AskMode;
  rate: string;
  by: string;
  why: string;
  upi: string;
  /** Who is asked, with their own amount for "Different amounts". */
  people: { id: string; amount: string }[];
}

/* ---------- WhatsApp ---------- */

const upiLine = (upi: string | null) => (upi ? ` UPI: ${upi}` : "");

export function askMessage(o: { name: string; amount: number; host: string; event: string; ask: Pick<Ask, "by" | "why" | "upi"> }): string {
  const why = o.ask.why?.trim();
  return `Hi ${o.name}, please send ${formatRupees(o.amount)} to ${o.host} for ${o.event}${o.ask.by ? ` by ${dayMonth(o.ask.by)}` : ""}.${why ? ` It’s ${why}.` : ""} It counts towards your share of the final cost.${upiLine(o.ask.upi)}`;
}

export function settleMessage(o: { name: string; amount: number; to: string; event: string; upi: string | null }): string {
  return `Hi ${o.name}, to settle up for ${o.event}, please pay ${formatRupees(o.amount)} to ${o.to}.${upiLine(o.upi)}`;
}

/** One message for the group: who pays whom. No UPI IDs: those are only for whoever owes that person. */
export function settleAllMessage(o: { event: string; lines: { from: string; to: string; amount: number }[]; seeIt: boolean }): string {
  return `To settle up for ${o.event}:\n${o.lines.map((l) => `${l.from} pays ${l.to} ${formatRupees(l.amount)}`).join("\n")}${o.seeIt ? "\nSign in to Pangat to see how it adds up." : ""}`;
}

export const squareMessage = (event: string) => `${event}: all the costs are settled. Nobody owes anybody. Thank you!`;

/** Opens the chat, or lets the host choose one when there is no mobile. */
export function chatLink(mobile: string | null, text: string): string {
  return `https://wa.me/${(mobile ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
