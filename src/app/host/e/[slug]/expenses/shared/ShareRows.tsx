"use client";

import { useState } from "react";
import { rupeesInput } from "@/lib/expenses";
import { MAX_FAMILY, shareProblem, shareSummary, usualCount, wholeRupees, type Family, type Person, type Share, type SharedSplit } from "@/lib/sharedExpenses";
import { Counter, many, Rows, tick } from "./bits";
import type { FamilyDays } from "./ExpenseDialog";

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

/** Who pays what: every share can be typed over, and the others share the rest (owner, 31 Dec). */
export default function ShareRows({
  split,
  total,
  list,
  shares,
  changes,
  families,
  familyDays,
  onTick,
  onChange,
}: {
  split: SharedSplit;
  total: number;
  list: Person[];
  shares: Share[];
  changes: Changes;
  families: Family[];
  familyDays: FamilyDays;
  onTick: (id: string) => void;
  onChange: (c: Changes) => void;
}) {
  // The box being typed in shows what was typed, even when that is nothing.
  const [typing, setTyping] = useState<string | null>(null);
  const counted = split === "size" || split === "veg";
  const exact = split === "exact";
  const { heads, set } = changes;
  const moved = (p: Person) => counted && heads[p.id] !== undefined && heads[p.id] !== usualCount(split, p);
  const isSet = (id: string) => !exact && !!set[id]?.trim();
  const changed = !exact && list.some((p) => shares.some((s) => s.person === p.id) && (isSet(p.id) || moved(p)));
  const wrong = rowsProblem(split, total, shares, set);

  const note = (p: Person) => {
    const usual = usualCount(split, p);
    const f = families.find((x) => x.id === p.householdId && x.coming);
    return `${f && (split === "veg" ? f.nonveg : f.size) === usual ? "Reply says" : "Usually"} ${usual}`;
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3">
          <strong className="text-sm font-semibold">Who pays what</strong>
          {changed && (
            <button type="button" onClick={() => onChange({ heads: {}, set: {} })} className="min-h-9 px-2 font-semibold text-kumkum underline underline-offset-[3px]">
              Undo all changes
            </button>
          )}
        </div>
        {!exact && <p className="text-sm text-ink-soft">Type over an amount to change it. The others share the rest.</p>}
      </div>
      <Rows label="Who pays what">
        {list.map((p) => {
          const part = shares.find((s) => s.person === p.id);
          const mine = !!part && (isSet(p.id) || moved(p));
          const days = p.householdId && familyDays?.[p.householdId];
          const words = part && (split === "veg" ? `${part.weight} non-veg` : many(part.weight, "person", "people"));
          return (
            <div key={p.id} className="flex min-h-[3.875rem] items-center gap-x-3 gap-y-1 px-3 py-2 max-sm:flex-wrap max-sm:gap-x-2">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input type="checkbox" className={tick} checked={!!part} onChange={() => onTick(p.id)} />
                <span className="min-w-0">
                  <span className="wrap-names font-semibold">{p.host && p.name !== "You" ? `${p.name} (you)` : p.name}</span>
                  {days && <span className="block text-[0.8125rem] text-ink-soft">{days}</span>}
                  {part && !counted && <span className="block text-[0.8125rem] text-ink-soft">{many(p.size, "person", "people")}</span>}
                  {part && moved(p) && <span className="block text-[0.8125rem] font-semibold text-haldi-deep">{note(p)}</span>}
                </span>
              </label>
              {mine && (
                <button
                  type="button"
                  aria-label={`Undo your changes for ${p.name}`}
                  onClick={() => onChange({ heads: without(heads, p.id), set: without(set, p.id) })}
                  className={`min-h-11 shrink-0 px-1.5 text-sm font-semibold text-kumkum underline underline-offset-[3px] ${counted ? "max-sm:order-2" : ""}`}
                >
                  Undo
                </button>
              )}
              {part && counted && (
                <span className="shrink-0 max-sm:order-1 max-sm:grow max-sm:basis-[calc(100%-5rem)] max-sm:pl-[34px]">
                  <Counter
                    value={part.weight}
                    text={words!}
                    least={split === "veg" ? 0 : 1}
                    most={MAX_FAMILY}
                    onChange={(n) => onChange({ heads: { ...heads, [p.id]: n }, set })}
                    less={`One fewer for ${p.name}`}
                    more={`One more for ${p.name}`}
                  />
                </span>
              )}
              {part ? (
                <span className="flex shrink-0 items-center gap-1.5 font-semibold text-ink-soft">
                  ₹
                  <input
                    className={`input !w-28 text-right font-semibold tabular-nums ${isSet(p.id) ? "!border-haldi-deep !bg-haldi-soft" : ""}`}
                    inputMode="numeric"
                    aria-label={`${p.name} pays, in rupees`}
                    value={typing === p.id || exact || isSet(p.id) ? (set[p.id] ?? "") : rupeesInput(part.share)}
                    placeholder="0"
                    onChange={(e) => {
                      setTyping(p.id);
                      onChange({ heads, set: { ...set, [p.id]: e.target.value } });
                    }}
                    onBlur={() => setTyping(null)}
                  />
                </span>
              ) : (
                <span className="shrink-0 text-sm text-ink-soft">Not in this</span>
              )}
            </div>
          );
        })}
      </Rows>
      {total > 0 && (
        <p role="status" className={`font-semibold ${wrong ? "text-danger" : "text-kumkum"}`}>
          {wrong ?? shareSummary(split, total, shares)}
        </p>
      )}
      {counted && <p className="text-sm text-ink-soft">A number of people changed here is for this expense only. To change it everywhere, correct their reply, or change it in Who’s sharing.</p>}
    </div>
  );
}

/** With exact amounts, the shares as they stand are the start. */
export const asTyped = (shares: Share[]): Record<string, string> => Object.fromEntries(shares.map((s) => [s.person, s.share ? rupeesInput(s.share) : ""]));
