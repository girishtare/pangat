import { describe, expect, it } from "vitest";
import { addsUp, canChange, expenseChange, forFriend, friendDraft, googleName, readCode, removedText, whenLine } from "@/lib/friends";
import { balances, EMPTY_BOOK, readExpense, shareOut, type Person, type SharedBook, type SharedExpense } from "@/lib/sharedExpenses";

const r = (n: number) => n * 100;
const person = (id: string, size: number, extra: Partial<Person> = {}): Person => ({
  id, size, nonveg: 1, host: id === "amit", householdId: `h-${id}`, contactId: `c-${id}`, name: id[0].toUpperCase() + id.slice(1), mobile: "+919800000000", sharing: true, out: false, kept: 0, asked: false, askOwn: null, askSent: true, upi: `${id}@bank`, ...extra,
});
const PEOPLE = [person("amit", 4), person("farah", 3), person("kavita", 2), person("neha", 1), person("rohit", 4)];
const expense = (title: string, amount: number, by: string, extra: Partial<SharedExpense> = {}, who = PEOPLE, paid = amount): SharedExpense => {
  const split = extra.split ?? "size";
  const w = who.map((p) => (split === "equal" ? 1 : p.size));
  const s = shareOut(r(amount), w);
  return {
    id: title, version: 1, title, vendor: "Secret vendor", functionId: null, category: "other", amount: r(amount), pricing: null, split, dueDate: null, billPath: "ev/x/y.jpg", notes: "Secret note", createdAt: "2027-02-19T10:00:00Z", addedBy: by === "amit" ? null : by,
    payments: paid ? [{ by, amount: r(paid), paidOn: "2027-02-19", method: "upi" }] : [],
    shares: who.map((p, i) => ({ person: p.id, weight: w[i], share: s[i] })),
    ...extra,
  };
};
// The approved design's own figures.
const TRIP: SharedBook = {
  ...EMPTY_BOOK,
  splitting: true,
  people: PEOPLE,
  expenses: [
    expense("Villa", 35000, "amit"),
    expense("Petrol", 4200, "farah"),
    expense("Dinner", 8400, "rohit"),
    expense("Kayaks", 3600, "kavita", { split: "equal" }, PEOPLE.filter((p) => ["farah", "kavita", "rohit"].includes(p.id))),
    expense("Breakfast", 1400, "neha"),
  ],
};

describe("how it adds up", () => {
  const check = (book: SharedBook) => {
    const b = balances(book);
    for (const p of book.people) {
      const { shares, moved } = addsUp(book, p.id);
      const total = (l: { amount: number }[]) => l.reduce((n, x) => n + x.amount, 0);
      expect(total(shares)).toBe(b.get(p.id)!.share);
      expect(b.get(p.id)!.paid + total(moved) - total(shares)).toBe(b.get(p.id)!.balance);
    }
  };
  it("comes to the design's figures", () => {
    expect(balances(TRIP).get("farah")!.balance).toBe(r(-7500));
    expect(addsUp(TRIP, "farah").shares.map((l) => l.how).slice(0, 4)).toEqual(["₹35,000 ÷ 14 people × 3", "₹4,200 ÷ 14 people × 3", "₹8,400 ÷ 14 people × 3", "₹3,600 ÷ 3 families"]);
    check(TRIP);
  });
  it("still does with part payments, advances, settlements and money kept from someone", () => {
    check({
      ...TRIP,
      people: [...PEOPLE, person("suresh", 2, { sharing: false, out: true, kept: r(5001) })],
      expenses: [...TRIP.expenses, expense("Bus", 9001, "amit", {}, PEOPLE, 2001), expense("Cake", 500, "amit", { split: "none", shares: [] })],
      advances: [{ person: "farah", amount: r(7500), paidOn: "2027-02-01", method: "upi" }, { person: "suresh", amount: r(5001), paidOn: "2027-02-01", method: "upi" }],
      settlements: [{ id: "1", from: "rohit", to: "amit", amount: r(3000) }],
    });
  });
});

describe("what a friend's browser gets", () => {
  it("has no phone numbers, notes, vendors or ids of other records, and a UPI ID only for someone they owe", () => {
    const seen = forFriend({ ...TRIP, ask: { mode: "person", rate: r(100), by: null, why: null, upi: "host@bank" }, claims: [{ id: "1", kind: "settle", from: "rohit", to: "neha", amount: 100, method: "upi" }] }, "farah");
    const text = JSON.stringify(seen);
    for (const secret of ["+9198", "Secret", "h-amit", "c-amit", "host@bank", "rohit@bank", "neha@bank", "ev/x"]) expect(text).not.toContain(secret);
    expect(seen.people.find((p) => p.id === "amit")!.upi).toBe("amit@bank");
    expect(seen.claims).toEqual([]);
    expect(balances(seen)).toEqual(balances(TRIP));
  });
});

describe("a friend's own expense", () => {
  const petrol = TRIP.expenses[1];
  it("can be changed only by the family that added it, while it is still simple", () => {
    expect(canChange(petrol, "farah")).toBe(true);
    expect(canChange(petrol, "rohit")).toBe(false);
    expect(canChange(petrol, null)).toBe(false);
    expect(canChange({ ...petrol, addedBy: null }, null)).toBe(false);
    expect(canChange({ ...petrol, split: "exact" }, "farah")).toBe(false);
    expect(canChange({ ...petrol, payments: [{ ...petrol.payments[0], amount: r(100) }] }, "farah")).toBe(false);
    expect(canChange({ ...petrol, payments: [{ ...petrol.payments[0], by: "amit" }] }, "farah")).toBe(false);
  });
  it("is paid in full by them and keeps what the form doesn't ask", () => {
    const d = friendDraft({ id: petrol.id, version: 1, title: "Petrol", amount: "4,500", split: "size", who: PEOPLE.map((p) => p.id) }, "farah", "2027-03-01", petrol);
    const read = readExpense(d, TRIP, petrol, []);
    if (!read.ok) throw new Error(read.error);
    expect(read.row.payments).toEqual([{ by: "farah", amount: r(4500), paidOn: "2027-02-19", method: "upi" }]);
    expect(read.row.notes).toBe("Secret note");
    expect(expenseChange(petrol, read.row)).toBe("changed Petrol from ₹4,200 to ₹4,500");
    expect(expenseChange(undefined, read.row)).toBe("added Petrol, ₹4,500");
  });
  it("can't undo what the host set", () => {
    const shares = petrol.shares.map((s) => (s.person === "rohit" ? { ...s, share: r(2000), set: true } : { ...s, share: r(220 * s.weight) }));
    const changed = { ...petrol, shares };
    const book = { ...TRIP, expenses: [changed] };
    expect(canChange(changed, "farah")).toBe(true);
    const read = readExpense(friendDraft({ id: petrol.id, version: 1, title: "Petrol", amount: "5,000", split: "size", who: PEOPLE.map((p) => p.id) }, "farah", "2027-03-01", changed), book, changed, []);
    if (!read.ok) throw new Error(read.error);
    expect(read.row.shares.map((s) => s.share / 100)).toEqual([1200, 900, 600, 300, 2000]);
    expect(addsUp(book, "rohit").shares).toEqual([{ title: "Petrol", how: "A share set by Amit", amount: r(2000) }]);
    expect(addsUp(book, "farah").shares[0]).toEqual({ title: "Petrol", how: "What’s left of ₹4,200 ÷ 10 people × 3", amount: r(660) });
  });
  it("is named when the host removes it", () => {
    expect(removedText(petrol, TRIP)).toBe("removed Petrol, ₹4,200, added by Farah");
    expect(removedText(petrol, TRIP, "farah")).toBe("removed Petrol, ₹4,200");
  });
});

it("says which days a family comes", () => {
  const days = (a: number, b: number, c: number) => [{ name: "Friday", heads: a }, { name: "Saturday", heads: b }, { name: "Sunday", heads: c }];
  expect(whenLine(days(4, 4, 4), true)).toBe("All three days");
  expect(whenLine(days(0, 2, 2), true)).toBe("Saturday and Sunday");
  expect(whenLine(days(2, 4, 4), true)).toBe("Friday 2, Saturday 4 and Sunday 4");
  expect(whenLine(days(0, 0, 0), true)).toBeNull();
  expect(whenLine([{ name: "Dinner", heads: 2 }], false)).toBeNull();
});

describe("googleName", () => {
  it("tidies the name on a Google login", () => {
    expect(googleName({ full_name: "  Asha \n Rao " })).toBe("Asha Rao");
    expect(googleName({ full_name: "x".repeat(80) })).toHaveLength(60);
  });
  it("is null without a usable name", () => {
    for (const meta of [undefined, null, {}, { full_name: "  " }, { full_name: 7 }]) expect(googleName(meta)).toBeNull();
  });
});

describe("readCode", () => {
  it("takes whatever length Supabase sends", () => {
    for (const c of ["123456", "86979266", "1234567890"]) expect(readCode(c)).toBe(c);
    expect(readCode(" 8697 9266 ")).toBe("86979266");
  });
  it("refuses what can't be a code", () => {
    for (const c of ["", "12345", "12345678901", null]) expect(readCode(c)).toBeNull();
  });
});
