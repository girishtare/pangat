// What friends see once they sign in, on get-togethers and trips (owner, 31 Dec).
// Rules: docs/features/friends-sign-in/friends-sign-in-brief.md. Pure logic, used
// by the pages and the server alike; money sums come from sharedExpenses.ts.

import type { EmailCard } from "./emailDesign";
import { formatRupees as rs } from "./expenses";
import {
  balances,
  keptChanges,
  paidOf,
  shareOut,
  whoPaysWhom,
  type Claim,
  type ExpenseDraft,
  type ExpenseRow,
  type SharedBook,
  type SharedExpense,
} from "./sharedExpenses";

/** The kinds of event friends can sign in to. */
export const FRIEND_KINDS = ["get_together", "trip"];
export const hasFriends = (kind: string): boolean => FRIEND_KINDS.includes(kind);

/** The host's switches (Event settings, What guests can see). */
export interface FriendAccess {
  signIn: boolean;
  list: boolean;
  costs: boolean;
  /** Friends can add what they paid. */
  add: boolean;
}

export const MAX_IN_FAMILY = 2;
export const MAX_FRIEND_TITLE = 80;
export const MAX_NAME = 60;

/** The digits of a code as typed or pasted; null when it can't be one. Supabase sends 6 to 10, set in its dashboard. */
export function readCode(typed: unknown): string | null {
  const digits = String(typed ?? "").replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 10 ? digits : null;
}

/** The name on a Google login, from what the login carries; null when there is none. */
export function googleName(meta: unknown): string | null {
  const full = (meta as { full_name?: unknown } | null | undefined)?.full_name;
  return typeof full === "string" ? full.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim() || null : null;
}

/** Someone's name in Changes. A host without one is "You" on their own page, which would be wrong for everyone else. */
export function nameIn(book: SharedBook, id: string): string {
  const p = book.people.find((x) => x.id === id);
  return !p ? "someone" : p.host && p.name === "You" ? "the host" : p.name;
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/* ---------- What leaves the server ---------- */

/**
 * The book as a friend's browser gets it. Phone numbers, notes, vendors and the
 * links to contacts and families never do; a UPI ID goes only to someone who
 * owes that person, or is sending them an advance.
 */
export function forFriend(book: SharedBook, me: string | null): SharedBook {
  const pay = new Set(me ? whoPaysWhom(balances(book)).filter((t) => t.from === me).map((t) => t.to) : []);
  const mine = book.people.find((p) => p.id === me);
  const asked = !!book.ask && !!mine?.asked;
  return {
    ...book,
    ask: book.ask && { ...book.ask, upi: null },
    people: book.people.map((p) => ({
      ...p,
      was: undefined,
      householdId: null,
      contactId: null,
      mobile: null,
      askSent: false,
      upi: p.id === me || pay.has(p.id) || (p.host && asked) ? (p.upi ?? (p.host ? (book.ask?.upi ?? null) : null)) : null,
    })),
    expenses: book.expenses.map((e) => ({
      ...e,
      vendor: null,
      notes: null,
      functionId: null,
      dueDate: null,
      // Only whether there is one; the file is opened through its own address.
      billPath: e.billPath ? "yes" : null,
      pricing: null,
    })),
    claims: book.claims.filter((c) => c.from === me || c.to === me),
    seenAt: null,
  };
}

/* ---------- How it adds up ---------- */

export interface SumLine {
  title: string;
  how: string;
  amount: number;
}

/** One family's balance, line by line. The lines always come to the balance: `paid` less `shares`, plus `moved`. */
export function addsUp(book: SharedBook, id: string): { shares: SumLine[]; moved: SumLine[] } {
  const shares: SumLine[] = [];
  const moved: SumLine[] = [];
  const name = (x: string) => nameIn(book, x);
  for (const e of book.expenses) {
    const i = e.split === "none" ? -1 : e.shares.findIndex((s) => s.person === id);
    if (i < 0) continue;
    const paid = paidOf(e);
    if (!paid) continue;
    const amount = shareOut(paid, e.shares.map((s) => s.share))[i];
    const total = e.shares.reduce((n, s) => n + (s.set ? 0 : s.weight), 0);
    const sum = rs(paid) + (paid < e.amount ? " paid so far" : "");
    // With set shares, the others share what those leave.
    const free = e.shares.filter((s) => !s.set);
    const some = free.length < e.shares.length;
    const from = some ? `What’s left of ${sum}` : sum;
    const how =
      e.shares[i].set
        ? `A share set by ${name(book.people.find((p) => p.host)?.id ?? "")}`
        : e.split === "exact"
        ? `An amount set for each ${book.one ? "guest" : "family"}`
        : e.split === "equal"
          ? `${from} ÷ ${many(free.length, "family", "families")}`
          : `${from} ÷ ${e.split === "veg" ? `${total} non-veg` : many(total, "person", "people")} × ${e.shares[i].weight}`;
    shares.push({ title: e.title, how, amount });
  }
  // Money kept from someone who dropped out comes off everyone still sharing.
  const sharing = book.people.filter((p) => p.sharing);
  for (const k of book.people) {
    if (!k.kept || !sharing.length) continue;
    if (k.id === id) shares.push({ title: "Kept towards the costs", how: "They can’t come any more", amount: k.kept });
    const at = sharing.findIndex((p) => p.id === id);
    if (at >= 0) shares.push({ title: `Kept from ${k.name}`, how: "Taken off everyone’s share", amount: -shareOut(k.kept, sharing.map((p) => p.size))[at] });
  }
  const me = book.people.find((p) => p.id === id);
  for (const a of book.advances) {
    if (a.person === id) moved.push({ title: "Advance sent", how: "Counts towards the share", amount: a.amount });
    if (me?.host) moved.push({ title: `Advance from ${name(a.person)}`, how: "Held for the costs", amount: -a.amount });
  }
  for (const s of book.settlements) {
    if (s.from === id) moved.push({ title: `Paid ${name(s.to)} back`, how: "To settle up", amount: s.amount });
    if (s.to === id) moved.push({ title: `Got back from ${name(s.from)}`, how: "To settle up", amount: -s.amount });
  }
  return { shares: shares.filter((l) => l.amount !== 0), moved };
}

/* ---------- Changes ---------- */

/** The line for Changes when an expense is saved; null when nothing everyone sees is different. */
export function expenseChange(before: SharedExpense | undefined, after: ExpenseRow): string | null {
  if (!before) return `added ${after.title}, ${rs(after.amount)}`;
  const named = before.title === after.title ? after.title : `${before.title} to ${after.title}`;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (before.amount !== after.amount) return `changed ${named}${before.title === after.title ? "" : ","} from ${rs(before.amount)} to ${rs(after.amount)}`;
  if (before.title !== after.title) return `changed ${named}`;
  const who = (s: SharedExpense["shares"]) => s.map((x) => x.person).sort();
  const shares = (s: SharedExpense["shares"]) => s.map((x) => [x.person, x.share]).sort();
  if (before.split !== after.split || !same(who(before.shares), who(after.shares))) return `changed who shares ${after.title}`;
  if (!same(shares(before.shares), shares(after.shares))) return `changed the shares of ${after.title}`;
  if (!same(before.payments.map((p) => [p.by, p.amount]), after.payments.map((p) => [p.by, p.amount]))) return `changed what’s been paid for ${after.title}`;
  return null;
}

/** "removed Ice cream, ₹600, added by Farah" (who added it is only said when someone else removes it). */
export function removedText(e: SharedExpense, book: SharedBook, by: string | null = null): string {
  const adder = e.addedBy && e.addedBy !== by ? nameIn(book, e.addedBy) : null;
  return `removed ${e.title}, ${rs(e.amount)}${adder ? `, added by ${adder}` : ""}`;
}

export function arrivedText(book: SharedBook, c: Claim): string {
  return `said ${rs(c.amount)} from ${nameIn(book, c.from)} to ${nameIn(book, c.to)} arrived`;
}

/* ---------- Adding what they paid ---------- */

/** What a friend's form sends. Who paid isn't in it: always their own family. */
export interface FriendExpense {
  id: string | null;
  version: number;
  title: string;
  amount: string;
  split: string;
  who: string[];
}

/**
 * Theirs to change: they added it, and it is still as their form makes it (paid
 * in full by them, shared by size or equally). Once the host has changed it
 * into something the form can't show, only the host can change it.
 */
export function canChange(e: SharedExpense, me: string | null): boolean {
  return (
    me !== null &&
    e.addedBy === me &&
    e.pricing === null &&
    (e.split === "size" || e.split === "equal") &&
    e.payments.length === 1 &&
    e.payments[0].by === me &&
    e.payments[0].amount === e.amount
  );
}

/** Their form as the host's pop-up would send it, so one set of checks covers both. What the form doesn't ask is kept. */
export function friendDraft(f: FriendExpense, me: string, today: string, saved?: SharedExpense): ExpenseDraft {
  return {
    id: f.id,
    version: f.version,
    title: f.title,
    pricing: { price: f.amount, discount: "", discountKind: "amount", gst: "", gstOther: "", gstMode: "extra" },
    payments: [{ by: me, amount: f.amount, paidOn: saved?.payments[0]?.paidOn ?? today, method: saved?.payments[0]?.method ?? "upi" }],
    dueDate: "",
    split: f.split,
    who: f.who,
    // What the host set stays set.
    ...keptChanges(f.split, saved),
    exact: {},
    vendor: saved?.vendor ?? "",
    functionId: saved?.functionId ?? "",
    category: saved?.category ?? "other",
    notes: saved?.notes ?? "",
  };
}

/* ---------- Who's coming ---------- */

export interface Coming {
  id: string;
  name: string;
  /** Most people on any one day or function; 0 = can't come; null = not replied yet. */
  heads: number | null;
  /** Which days or functions, when there are several. */
  when: string | null;
}

/** "All three days", "Saturday and Sunday", "Friday 2, Saturday 4". */
export function whenLine(parts: { name: string; heads: number }[], trip: boolean): string | null {
  if (parts.length < 2) return null;
  const on = parts.filter((p) => p.heads > 0);
  if (!on.length) return null;
  const list = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
  if (new Set(on.map((p) => p.heads)).size > 1) return list(on.map((p) => `${p.name} ${p.heads}`));
  if (on.length === parts.length) return trip ? `All ${["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"][parts.length] ?? parts.length} days` : list(on.map((p) => p.name));
  return list(on.map((p) => p.name));
}

/** What the host sends a family on WhatsApp: their own link and how to sign in. */
export function friendLinkText(o: { name: string; event: string; link: string; costs: boolean; list: boolean }): string {
  const see = [o.list ? "who’s coming" : "", o.costs ? "the costs" : ""].filter(Boolean).join(" and ") || "the details";
  return `Hi ${o.name}, this is your family’s link for ${o.event}: ${o.link}\n\nReply there, then tap “Sign in to see it” for ${see}. Use Google or a code by email. There’s no password.`;
}

/** The email someone gets when they are let in. */
export function letInEmail(o: { name: string; event: string; family: string; url: string }): EmailCard {
  return {
    badge: "You’re in",
    heading: "You can see the event now",
    greeting: `Hi ${o.name},`,
    paragraphs: [`You’ve been let in to ${o.event}, for ${o.family}. See who’s coming and the costs whenever you like.`],
    button: { label: "Open the event", url: o.url },
    footnote: "If you didn’t ask to join, you can ignore this email.",
    siteUrl: new URL(o.url).origin,
  };
}

/** The host's name inside a sentence: "Ask the host" when they haven't given one. */
export const mid = (name: string) => (name === "The host" ? "the host" : name);
