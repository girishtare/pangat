import { describe, expect, it } from "vitest";
import { dateChangeNotes, daysLine, nightCounts, startTripAnswer, tripAnswers, tripDates, tripDay, tripHeadline, tripLength, tripRange } from "../src/lib/trip";

const noon = (d: string) => `${d}T12:00:00+05:30`;
const FRI = "2027-02-19";
const SAT = "2027-02-20";
const SUN = "2027-02-21";
const MON = "2027-02-22";

describe("the dates of a trip", () => {
  it("counts days and nights, and says what is wrong", () => {
    expect(tripDates(FRI, SUN)).toEqual([FRI, SAT, SUN]);
    expect(tripLength(FRI, SUN)).toEqual({ ok: true, text: "3 days, 2 nights" });
    expect(tripLength(FRI, SAT)?.text).toBe("2 days, 1 night");
    expect(tripLength(FRI, FRI)?.text).toBe("One day only. A get-together fits better.");
    expect(tripLength(SAT, FRI)?.text).toBe("The last day can't be before the first.");
    expect(tripLength("2027-02-01", "2027-02-14")?.ok).toBe(true);
    expect(tripLength("2027-02-01", "2027-02-15")).toEqual({ ok: false, text: "A trip can be up to 14 days." });
    expect(tripLength("2027-02-01", "2099-02-15")?.ok).toBe(false);
    expect(tripLength("", SUN)).toBeNull();
  });
  it("names days and the span", () => {
    expect(tripDay(FRI, null)).toEqual({ nameEn: "Fri 19 Feb", nameMr: null, startsAt: noon(FRI) });
    expect(tripDay(FRI, "hi").nameMr).toMatch(/19/);
    expect(tripRange([noon(SUN), noon(FRI)])).toBe("Fri 19 to Sun 21 Feb");
    expect(tripRange([noon(FRI), noon(SUN)], "en", "long")).toBe("Fri 19 to Sun 21 February");
    expect(tripRange([noon("2027-02-27"), noon("2027-03-01")])).toBe("Sat 27 Feb to Mon 1 Mar");
    expect(tripRange([])).toBeNull();
  });
});

describe("a family's reply", () => {
  const ids = ["f", "s", "u"];
  it("starts with everyone on every day", () => {
    const a = startTripAnswer(ids, [], 4);
    expect(tripAnswers({ ...a, nonveg: 3 }, ids).map((x) => [x.coming, x.heads, x.veg])).toEqual([[true, 4, 1], [true, 4, 1], [true, 4, 1]]);
  });
  it("sends no for a day they aren't there, and caps non-veg on smaller days", () => {
    const a = { count: 4, on: {}, each: { f: 2, s: 4, u: 0 }, nonveg: 3 };
    expect(tripAnswers(a, ids).map((x) => [x.coming, x.heads, x.veg])).toEqual([[true, 2, 0], [true, 4, 1], [false, 0, 0]]);
  });
  it("comes back as it was saved, with a new day unticked", () => {
    const yes = (functionId: string, heads: number, nonveg = 0) => ({ functionId, status: "yes" as const, heads, nonveg });
    const no = (functionId: string) => ({ functionId, status: "no" as const, heads: 0, nonveg: 0 });
    expect(startTripAnswer(ids, [no("f"), yes("s", 2)], 5)).toEqual({ count: 2, on: { f: false, s: true, u: false }, each: null, nonveg: 0 });
    expect(startTripAnswer(ids, [yes("f", 2, 2), yes("s", 4, 3), no("u")], 5)).toEqual({ count: 4, on: { f: true, s: true, u: false }, each: { f: 2, s: 4, u: 0 }, nonveg: 3 });
    expect(startTripAnswer(ids, [no("f"), no("s"), no("u")], 5)).toEqual({ count: 5, on: { f: true, s: true, u: true }, each: null, nonveg: 0 });
  });
});

describe("Home", () => {
  // The five families of the approved design.
  const families = [[4, 4, 4], [3, 3, 3], [0, 2, 2], [1, 1, 0], [2, 4, 4], [null, null, null]];
  it("counts who sleeps over", () => {
    expect(nightCounts(families, 3)).toEqual([10, 13]);
  });
  it("speaks for the fullest day", () => {
    const days = [{ startsAt: noon(FRI), expected: 10 }, { startsAt: noon(SAT), expected: 14 }, { startsAt: noon(SUN), expected: 13 }];
    expect(tripHeadline(days, false)).toBe("Expect 14 on Saturday");
    expect(tripHeadline(days, true)).toBe("14 were expected on Saturday");
    expect(tripHeadline([...days, { startsAt: noon("2027-02-27"), expected: 2 }], false)).toBe("Expect 14 on Sat 20 Feb");
  });
});

describe("dateChangeNotes", () => {
  const before = [FRI, SAT, SUN];
  const families = [
    { name: "Amit", yes: before, replied: true },
    { name: "Neha", yes: [FRI], replied: true },
    { name: "Meena", yes: [], replied: true },
    { name: "Suresh", yes: [], replied: false },
  ];
  it("says what is new, what goes and who is asked again", () => {
    expect(dateChangeNotes(before, before, families)).toEqual([]);
    const notes = dateChangeNotes(before, [SAT, SUN, MON], families);
    expect(notes.map((n) => n.title)).toEqual(["Mon 22 Feb is new", "Fri 19 Feb goes"]);
    expect(notes[0].detail).toMatch(/^The family who said yes hasn't answered for it yet/);
    expect(notes[1].detail).toBe("Replies for that day are dropped. Neha had no other day, so they go back to waiting.");
    expect(dateChangeNotes(before, [FRI, SAT], families)[0].detail).toBe("Replies for that day are dropped. Everyone who said yes still has another day.");
  });
  it("says when nothing stays", () => {
    expect(dateChangeNotes(before, ["2027-03-05", "2027-03-06"], families)).toEqual([
      { title: "Every day is new", detail: "All replies are dropped, so Amit, Neha and Meena go back to waiting." },
    ]);
  });
});

describe("daysLine", () => {
  it("shows days only when they differ", () => {
    const d = (...n: number[]) => n.map((heads, i) => ({ name: ["Fri 19 Feb", "Sat 20 Feb", "Sun 21 Feb"][i], heads }));
    expect(daysLine(d(4, 4, 4))).toBeNull();
    expect(daysLine(d(2, 4, 4))).toBe("Fri 2, Sat 4, Sun 4");
    expect(daysLine(d(0, 3, 0))).toBe("Sat 3");
  });
});
