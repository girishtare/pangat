import { describe, expect, it } from "vitest";
import { askKey, mergeSharers, sameExpense } from "@/lib/appCostForms";
import { NEW_HOST, settleAllMessage, type Ask, type ExpenseRow, type Family, type Person, type SharedBook, type SharedExpense } from "@/lib/sharedExpenses";

const person = (id: string, more: Partial<Person> = {}) =>
  ({ id, name: id, mobile: null, host: false, householdId: null, contactId: null, size: 2, nonveg: 0, sharing: true, asked: false, askOwn: null, ...more }) as Person;
const book = (...people: Person[]) => ({ people }) as unknown as SharedBook;
const amit = person("p1", { name: "Amit", host: true });
const farah = person("p2", { name: "Farah", householdId: "h2", size: 3, nonveg: 1 });
const pal = person("p3", { name: "Test Pal", size: 1 });
const was = { size: 3, nonveg: 1, sharing: true };

describe("who shares the cost, saved from the app", () => {
  it("keeps what someone else changed in another box", () => {
    const now = book(amit, { ...farah, nonveg: 2 });
    expect(mergeSharers(now, [], [{ id: "p2", ...was, size: 4, was }])).toEqual([{ id: "p2", size: 4, nonveg: 2, sharing: true }]);
  });
  it("is refused when both set the same box differently, or the person is gone", () => {
    expect(mergeSharers(book(amit, { ...farah, size: 5 }), [], [{ id: "p2", ...was, size: 4, was }])).toBeNull();
    expect(mergeSharers(book(amit), [], [{ id: "p2", ...was, was }])).toBeNull();
  });
  it("takes the same change sent twice as one", () => {
    expect(mergeSharers(book(amit, { ...farah, size: 4 }), [], [{ id: "p2", ...was, size: 4, was }])).toEqual([{ id: "p2", size: 4, nonveg: 1, sharing: true }]);
    expect(mergeSharers(book(amit, pal), [], [{ name: " test  pal ", size: 1, nonveg: 0, sharing: true, was: null }])).toEqual([{ id: "p3", size: 1, nonveg: 0, sharing: true }]);
  });
  it("finds the host before and after they have a row, and a family by its household", () => {
    const row = { id: NEW_HOST, size: 2, nonveg: 0, sharing: true, was: null };
    expect(mergeSharers(book(amit), [], [row])?.[0]).toMatchObject({ id: "p1" });
    const family = { id: "h9", size: 5, nonveg: 2 } as Family;
    const seen = { size: 4, nonveg: 2, sharing: false };
    // The reply changed from 4 to 5 while the page was open: the new number stands.
    expect(mergeSharers(book(amit), [family], [{ householdId: "h9", ...seen, sharing: true, was: seen }])).toEqual([
      { householdId: "h9", name: undefined, mobile: undefined, size: 5, nonveg: 2, sharing: true },
    ]);
  });
});

describe("an expense sent twice", () => {
  const row = {
    title: "Villa", amount: 100000, split: "size", vendor: null, functionId: null, category: "venue", notes: null, dueDate: null, pricing: null,
    shares: [{ person: "p1", weight: 2, share: 100000, set: false }],
    payments: [{ by: "p1", amount: 100000, paidOn: "2027-01-01", method: "upi" }],
  } as unknown as ExpenseRow;
  it("is the same one only when everything matches", () => {
    const saved = { ...row, id: "e1", version: 1, payments: [{ id: "x", ...row.payments[0] }] } as unknown as SharedExpense;
    expect(sameExpense(saved, row)).toBe(true);
    expect(sameExpense(saved, { ...row, amount: 90000 })).toBe(false);
    expect(sameExpense(saved, { ...row, payments: [] })).toBe(false);
  });
});

it("the key of an advance changes with the amount and with who is asked", () => {
  const ask = { mode: "person", rate: 100000, by: null, why: null, upi: null } as unknown as Ask;
  const key = askKey(ask, [{ ...farah, asked: true }, pal]);
  expect(askKey(null, [])).toBe("");
  expect(askKey(ask, [pal, { ...farah, asked: true }])).toBe(key);
  expect(askKey({ ...ask, rate: 200000 }, [{ ...farah, asked: true }, pal])).not.toBe(key);
  expect(askKey(ask, [{ ...farah, asked: true }, { ...pal, asked: true }])).not.toBe(key);
});

it("the message to everyone names each payment", () => {
  const o = { event: "Reunion", lines: [{ from: "Farah", to: "Amit", amount: 432000 }] };
  expect(settleAllMessage({ ...o, seeIt: false })).toBe("To settle up for Reunion:\nFarah pays Amit ₹4,320");
  expect(settleAllMessage({ ...o, seeIt: true })).toMatch(/Sign in to Pangat/);
});
