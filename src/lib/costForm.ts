import { GST_RATES, pctText, rupeesInput, type PricingText } from "./expenses";
import { shareProblem, wholeRupees, type Share, type SharedExpense, type SharedSplit } from "./sharedExpenses";

// What the expense form starts from and says while it is being filled in: the
// website's pop-up and the app's page alike.

/** The amount, discount and GST as they were typed. */
export function startPricing(e?: SharedExpense): PricingText {
  const p = e?.pricing;
  const d = p?.discount;
  const rate = p?.gstBp == null ? "" : pctText(p.gstBp);
  const listed = rate === "" || (GST_RATES as readonly string[]).includes(rate);
  return {
    price: e ? rupeesInput(p?.price ?? e.amount) : "",
    discount: !d ? "" : d.kind === "pct" ? pctText(d.bp) : rupeesInput(d.paise),
    discountKind: d?.kind ?? "amount",
    gst: listed ? rate : "other",
    gstOther: listed ? "" : rate,
    gstMode: p && !p.gstIncluded && p.gstBp !== null ? "extra" : "included",
  };
}

/** What the host changed on this one expense. Counts are kept apart for people and non-veg eaters. */
export interface Changes {
  heads: Record<string, number>;
  /** Typed over; with exact amounts, every share. */
  set: Record<string, string>;
}

export const without = <T,>(by: Record<string, T>, id: string) => Object.fromEntries(Object.entries(by).filter(([k]) => k !== id)) as Record<string, T>;

/** Why it can't be saved yet, or null. */
export function rowsProblem(split: SharedSplit, total: number, shares: Share[], set: Record<string, string>): string | null {
  if (split === "none" || !total) return null;
  return shares.some((s) => set[s.person]?.trim() && wholeRupees(set[s.person]) === null) ? "Enter each share in whole rupees." : shareProblem(split, total, shares);
}

/** With exact amounts, the shares as they stand are the start. */
export const asTyped = (shares: Share[]): Record<string, string> => Object.fromEntries(shares.map((s) => [s.person, s.share ? rupeesInput(s.share) : ""]));
