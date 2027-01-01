import type { AppSharer, AppSharing } from "./appApi";
import { NEW_HOST, type Ask, type Family, type Person, type SharedBook, type SharedExpense, type ExpenseRow, type SharerDraft } from "./sharedExpenses";

// The app's cost forms, when something else was saved meanwhile. Used by the
// server and the app.

/** The same expense in everything a form can set: a save that already arrived, sent once more. */
export function sameExpense(e: SharedExpense, r: ExpenseRow): boolean {
  const key = (x: SharedExpense | ExpenseRow) =>
    JSON.stringify([
      x.title, x.amount, x.split, x.vendor, x.functionId, x.category, x.notes, x.dueDate,
      x.pricing && [x.pricing.price, x.pricing.discount, x.pricing.gstBp, x.pricing.gstBp === null ? false : x.pricing.gstIncluded],
      x.shares.map((s) => [s.person, s.weight, s.share, !!s.set]),
      x.payments.map((p) => [p.by, p.amount, p.paidOn, p.method]),
    ]);
  return key(e) === key(r);
}

/** The advance asked for, and of whom: changes whenever any of it does. */
export function askKey(ask: Ask | null, people: Pick<Person, "id" | "asked" | "askOwn">[]): string {
  if (!ask) return "";
  const own = ask.mode === "own";
  return JSON.stringify([ask.mode, own ? null : ask.rate, ask.by, ask.why, ask.upi, people.filter((p) => p.asked).map((p) => [p.id, own ? p.askOwn : null]).sort()]);
}

const KEYS = ["size", "nonveg", "sharing"] as const;

/**
 * The rows that were touched, on top of the book as it is now: what someone
 * else changed on another family, or in another box, stays. Null when two
 * people set the same thing differently, or someone in it is gone.
 */
export function mergeSharers(book: SharedBook, families: Family[], rows: AppSharer[]): SharerDraft[] | null {
  const out: SharerDraft[] = [];
  for (const { was, ...r } of rows) {
    const known = book.people.find((p) =>
      r.id ? p.id === r.id || (r.id === NEW_HOST && p.host) : r.householdId ? p.householdId === r.householdId
        // Typed in: the same name again is the same person.
        : !p.householdId && !p.contactId && !p.host && p.name.toLowerCase() === (r.name ?? "").replace(/\s+/g, " ").trim().toLowerCase(),
    );
    if (r.id && !known) return null;
    const family = families.find((f) => f.id === r.householdId);
    const now: AppSharing | null = known ?? (family ? { size: family.size, nonveg: family.nonveg, sharing: false } : null);
    const next: AppSharing = { size: r.size, nonveg: r.nonveg, sharing: r.sharing };
    if (was && now) {
      for (const k of KEYS) {
        if (r[k] === was[k]) Object.assign(next, { [k]: now[k] });
        else if (now[k] !== was[k] && now[k] !== r[k]) return null;
      }
    }
    out.push(known ? { id: known.id, ...next } : { householdId: r.householdId, name: r.name, mobile: r.mobile, ...next });
  }
  return out;
}
