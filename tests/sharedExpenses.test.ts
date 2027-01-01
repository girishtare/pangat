import { describe, expect, it } from "vitest";
import {
  askMessage,
  balances,
  collecting,
  dropOut,
  EMPTY_BOOK,
  exactGap,
  isCollecting,
  shareOut,
  stillDue,
  usualCount,
  draftShares,
  keptChanges,
  perHead,
  reshare,
  shareProblem,
  shareSummary,
  splitRest,
  withReplies,
  whoPaysWhom,
  wholeRupees,
  type Person,
  type SharedBook,
  type SharedExpense,
  type SharedSplit,
} from "@/lib/sharedExpenses";

const rs = (n: number) => n * 100;
const person = (id: string, size: number, nonveg = 0): Person => ({
  id, size, nonveg, host: id === "amit", householdId: null, contactId: null, name: id, mobile: null, sharing: true, out: false, kept: 0, asked: id !== "amit", askOwn: null, askSent: false, upi: null,
});
const PEOPLE = [person("amit", 2, 2), person("farah", 2, 2), person("kavita", 2, 0), person("neha", 1, 1), person("rohit", 3, 2), person("suresh", 2, 1)];
const ALL = PEOPLE.map((p) => p.id);

function expense(id: string, amount: number, split: SharedSplit, who: string[], paid: [string, number][]): SharedExpense {
  const w = who.map((id) => usualCount(split, PEOPLE.find((p) => p.id === id)));
  const s = shareOut(rs(amount), w);
  return {
    id, version: 1, title: id, vendor: null, functionId: null, category: "other", amount: rs(amount), pricing: null, split, dueDate: null, billPath: null, notes: null, addedBy: null, createdAt: "",
    payments: paid.map(([by, a]) => ({ by, amount: rs(a), paidOn: "2027-02-20", method: "upi" })),
    shares: split === "none" ? [] : who.map((p, i) => ({ person: p, weight: w[i], share: s[i] })),
  };
}
const REUNION: SharedBook = {
  ...EMPTY_BOOK,
  splitting: true,
  people: PEOPLE,
  expenses: [
    expense("villa", 24000, "size", ALL, [["amit", 24000]]),
    expense("dinner", 14400, "size", ALL, [["farah", 14400]]),
    expense("bus", 9000, "size", ALL, [["kavita", 9000]]),
    expense("drinks", 6000, "equal", ["amit", "farah", "rohit", "suresh"], [["rohit", 6000]]),
    expense("cake", 1800, "equal", ALL, [["neha", 1800]]),
  ],
};
const advances = (list: [string, number][]) => list.map(([p, a]) => ({ person: p, amount: rs(a), paidOn: "2027-01-10", method: "upi" as const }));
const COLLECTING: SharedBook = {
  ...REUNION,
  ask: { mode: "person", rate: rs(2500), by: "2027-01-20", why: "to book the villa and food", upi: "amit@examplebank" },
  expenses: [
    expense("villa", 24000, "size", ALL, [["amit", 10000]]),
    expense("dinner", 14400, "size", ALL, []),
    expense("bus", 9000, "size", ALL, []),
  ],
  advances: advances([["farah", 5000], ["kavita", 5000], ["neha", 2500], ["rohit", 4000]]),
};
const drop = (book: SharedBook, id: string, pick: "back" | "keep" | "some", still: string[] = []) => {
  const d = dropOut(book, id, pick, still, balances(book).get(id)!.put);
  const after: SharedBook = {
    ...book,
    people: book.people.map((p) => (p.id === id ? { ...p, sharing: false, out: true, kept: d.kept } : p)),
    expenses: book.expenses.map((e) => ({ ...e, shares: d.changes.find((c) => c.id === e.id)?.shares ?? e.shares })),
  };
  return { d, after, b: balances(after) };
};
const total = (n: Iterable<number>) => [...n].reduce((a, b) => a + b, 0);

describe("shareOut", () => {
  it("gives spare rupees to the largest fractions, ties in list order", () => {
    expect(shareOut(rs(1000), [1, 1, 1, 1, 1, 1])).toEqual([167, 167, 167, 167, 166, 166].map(rs));
    expect(shareOut(rs(4800), [2, 2, 0, 1, 2, 1])).toEqual([1200, 1200, 0, 600, 1200, 600].map(rs));
    expect(shareOut(rs(14401), [2, 2, 2, 1, 3, 2])).toEqual([2400, 2400, 2400, 1200, 3601, 2400].map(rs));
    expect(shareOut(rs(100), [0, 0])).toEqual([0, 0]);
  });
});

describe("the reunion", () => {
  const b = balances(REUNION);
  it("works out each family's share, payments and balance", () => {
    expect(ALL.map((id) => b.get(id)!.share)).toEqual([9700, 9700, 8200, 4250, 13650, 9700].map(rs));
    expect(ALL.map((id) => b.get(id)!.balance)).toEqual([14300, 4700, 800, -2450, -7650, -9700].map(rs));
  });
  it("says who pays whom", () => {
    expect(whoPaysWhom(b).map((t) => [t.from, t.to, t.amount / 100])).toEqual([
      ["suresh", "amit", 9700], ["rohit", "farah", 4700], ["rohit", "amit", 2950], ["neha", "amit", 1650], ["neha", "kavita", 800],
    ]);
  });
  it("is square once those are paid", () => {
    const paid = { ...REUNION, settlements: whoPaysWhom(b).map((t, i) => ({ ...t, id: String(i) })) };
    expect(whoPaysWhom(balances(paid))).toEqual([]);
  });
  it("takes advances off what each family owes", () => {
    const after = { ...REUNION, advances: advances([["farah", 5000], ["kavita", 5000], ["neha", 2500], ["rohit", 7500], ["suresh", 5000]]) };
    const x = balances(after);
    expect(ALL.map((id) => x.get(id)!.balance)).toEqual([-10700, 9700, 5800, 50, -150, -4700].map(rs));
  });
  it("leaves out what isn't split", () => {
    const more = { ...REUNION, expenses: [...REUNION.expenses, expense("flowers", 1500, "none", [], [["amit", 1500]])] };
    expect(balances(more)).toEqual(b);
  });
});

describe("collecting advances", () => {
  const b = balances(COLLECTING);
  it("counts what is in and what is in hand", () => {
    expect(collecting(COLLECTING, b)).toMatchObject({ asked: rs(25000), in: rs(16500), bills: rs(10000), hand: rs(6500) });
  });
  it("opens settling up the day after the event, or when the host says", () => {
    expect(isCollecting(COLLECTING, "2027-02-20", "2027-02-20")).toBe(true);
    expect(isCollecting(COLLECTING, "2027-02-20", "2027-02-21")).toBe(false);
    expect(isCollecting({ ...COLLECTING, settling: true }, "2027-02-20", "2027-01-01")).toBe(false);
    expect(isCollecting({ ...COLLECTING, settling: false }, "2027-02-20", "2027-03-01")).toBe(true);
    expect(isCollecting({ ...COLLECTING, ask: null }, "2027-02-20", "2027-01-01")).toBe(false);
  });
  it("writes the request", () => {
    expect(askMessage({ name: "Farah", amount: rs(5000), host: "Amit", event: "Class of 2001 reunion", ask: COLLECTING.ask! })).toBe(
      "Hi Farah, please send ₹5,000 to Amit for Class of 2001 reunion by 20 Jan. It’s to book the villa and food. It counts towards your share of the final cost. UPI: amit@examplebank",
    );
  });
});

describe("dropping out after paying", () => {
  it("gives it all back: everyone else covers the share", () => {
    const { after, b } = drop(COLLECTING, "kavita", "back");
    expect(stillDue(after, b, "kavita")).toBe(rs(5000));
    expect(total([...b.values()].map((x) => x.full))).toBe(rs(47400));
    const back = { ...after, settlements: [{ id: "1", from: "amit", to: "kavita", amount: rs(5000) }] };
    expect(stillDue(back, balances(back), "kavita")).toBe(0);
    expect(collecting(back, balances(back)).hand).toBe(rs(1500));
  });
  it("keeps it towards the costs: it comes off the others", () => {
    const { after, b } = drop(COLLECTING, "kavita", "keep");
    expect(b.get("kavita")).toMatchObject({ full: rs(5000), balance: 0 });
    expect(stillDue(after, b, "kavita")).toBe(0);
    expect(total([...b.values()].map((x) => x.full))).toBe(rs(47400));
  });
  it("still pays for the bills ticked", () => {
    const { d, after, b } = drop(COLLECTING, "kavita", "some", ["villa"]);
    expect(d.share).toBe(rs(4000));
    expect(stillDue(after, b, "kavita")).toBe(rs(1000));
    expect(d.changes.map((c) => c.id)).toEqual(["dinner", "bus"]);
  });
  it("shares exact amounts out again so they add up, and covers a bill only they were in", () => {
    const exact = { ...expense("gifts", 1000, "exact", ["amit", "kavita", "neha"], []), shares: [["amit", 500], ["kavita", 200], ["neha", 300]].map(([p, s]) => ({ person: p as string, weight: 0, share: rs(s as number) })) };
    const own = expense("saree", 900, "size", ["kavita"], []);
    const { d } = drop({ ...COLLECTING, expenses: [exact, own] }, "kavita", "back");
    expect(d.changes[0].shares.map((s) => s.share)).toEqual([rs(625), rs(375)]);
    expect(total(d.changes[1].shares.map((s) => s.share))).toBe(rs(900));
  });
});

it("always adds up, whatever the numbers", () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 300; i++) {
    const book: SharedBook = {
      ...REUNION,
      expenses: Array.from({ length: 1 + rnd(5) }, (_, k) => {
        const amount = 1 + rnd(50000);
        const e = expense(`e${k}`, amount, (["size", "equal", "veg"] as const)[rnd(3)], ALL, [[ALL[rnd(6)], 1 + rnd(amount)]]);
        expect(total(e.shares.map((s) => s.share))).toBe(e.amount);
        return e;
      }),
      advances: advances([[ALL[1 + rnd(5)], 1 + rnd(9000)]]),
    };
    for (const x of [book, drop(book, ALL[1 + rnd(5)], (["back", "keep", "some"] as const)[rnd(3)], ["e0"]).after]) {
      const b = balances(x);
      expect(total([...b.values()].map((v) => v.balance))).toBe(0);
      const paid = { ...x, settlements: whoPaysWhom(b).map((t, n) => ({ ...t, id: String(n) })) };
      expect(whoPaysWhom(balances(paid))).toEqual([]);
    }
  }
});

it("reads whole rupees only", () => {
  expect(wholeRupees("₹1,20,000")).toBe(rs(120000));
  expect(wholeRupees("100.50")).toBeNull();
  expect(wholeRupees("")).toBeNull();
  expect(exactGap(rs(1000), [rs(500)])).toBe("₹500 still to share out");
  expect(exactGap(rs(1000), [rs(1500)])).toBe("₹500 too much");
  expect(exactGap(rs(1000), [rs(1000)])).toBeNull();
});

describe("split equally, with changes on one expense", () => {
  // The approved design's own figures.
  const FIVE = [person("amit", 4, 2), person("farah", 3, 3), person("kavita", 2, 0), person("neha", 1, 1), person("rohit", 4, 3)];
  const who = FIVE.map((p) => p.id);
  const of = (split: SharedSplit, o: { heads?: Record<string, number>; set?: Record<string, string>; who?: string[]; amount?: number } = {}) =>
    draftShares({ split, who: o.who ?? who, heads: o.heads ?? {}, set: o.set ?? {}, exact: {} }, rs(o.amount ?? 8400), FIVE);
  const pays = (s: { share: number }[]) => s.map((x) => x.share / 100);

  it("counts everyone the same, or every family", () => {
    expect(pays(of("size"))).toEqual([2400, 1800, 1200, 600, 2400]);
    expect(shareSummary("size", rs(8400), of("size"))).toBe("₹600 a person, 14 people.");
    expect(pays(of("equal"))).toEqual([1680, 1680, 1680, 1680, 1680]);
    expect(shareSummary("equal", rs(8400), of("equal"))).toBe("₹1,680 a family, 5 families.");
    expect(shareSummary("veg", rs(8400), of("veg"))).toBe("About ₹933 each, 9 non-veg eaters.");
  });
  it("shares the rest when one share is typed over", () => {
    const s = of("size", { set: { rohit: "3,000" } });
    expect(pays(s)).toEqual([2160, 1620, 1080, 540, 3000]);
    expect(shareSummary("size", rs(8400), s)).toBe("The other 10 people pay ₹540 each.");
    expect(perHead("size", rs(8400), s)).toEqual({ each: "₹540", heads: 10 });
    expect(splitRest("size", rs(8400), s)).toBe(", with some amounts set by hand. The other 10 people pay ₹540 each.");
    expect(splitRest("size", rs(8400), of("size"))).toBe(", ₹600 each.");
    expect(splitRest("none", rs(8400), [])).toBe(".");
    expect(keptChanges("size", { split: "size", shares: s }).set).toEqual({ rohit: "3000" });
    expect(keptChanges("equal", { split: "size", shares: s })).toEqual({ heads: {}, set: {} });
  });
  it("counts a family differently for this expense only", () => {
    expect(pays(of("size", { heads: { rohit: 8 } }))).toEqual([1867, 1400, 933, 467, 3733]);
    expect(pays(of("veg", { heads: { kavita: 1, rohit: 0 }, amount: 700 }))).toEqual([200, 300, 100, 100, 0]);
  });
  it("says why it doesn't add up", () => {
    const wrong = (split: SharedSplit, o: Parameters<typeof of>[1]) => shareProblem(split, rs(8400), of(split, o));
    expect(wrong("size", { set: { rohit: "6000", farah: "3000" } })).toBe("₹600 too much. Lower a share.");
    expect(wrong("size", { who: ["rohit"], set: { rohit: "0" } })).toBe("₹8,400 still to share out.");
    expect(wrong("veg", { who: ["kavita"] })).toBe("Nobody ticked eats non-veg.");
    expect(wrong("size", { who: [] })).toBe("Tick at least one family.");
    expect(wrong("size", { set: { rohit: "8400" } })).toBeNull();
  });
  it("keeps set shares when the amount changes, while they fit", () => {
    const s = of("size", { set: { rohit: "3,000" } });
    expect(pays(reshare(rs(4000), s, "size"))).toEqual([400, 300, 200, 100, 3000]);
    const less = reshare(rs(2800), s, "size");
    expect(total(pays(less))).toBe(2800);
    expect(less.every((x) => x.set)).toBe(true);
  });
  it("lets the others cover someone who drops out", () => {
    const book: SharedBook = { ...EMPTY_BOOK, splitting: true, people: FIVE, expenses: [{ ...expense("dinner", 8400, "size", [], [["amit", 8400]]), shares: of("size", { set: { rohit: "3000" } }) }] };
    expect(pays(drop(book, "neha", "back").d.changes[0].shares)).toEqual([2400, 1800, 1200, 3000]);
    expect(pays(drop(book, "rohit", "back").d.changes[0].shares)).toEqual([3360, 2520, 1680, 840]);
  });
  it("follows the reply unless the host chose the size", () => {
    const kin = { ...person("rohit", 1), householdId: "h" };
    const book = (p: Person) => withReplies({ ...EMPTY_BOOK, people: [person("amit", 1), p] }, [{ id: "h", name: "Rohit", mobile: null, coming: true, size: 4, nonveg: 3 }], "Amit").people[1].size;
    expect(book(kin)).toBe(4);
    expect(book({ ...kin, sizeOwn: true })).toBe(1);
  });
});
