import { describe, expect, it } from "vitest";
import { asOnePerson, forMessage, toOnePerson } from "@/lib/inviteFor";
import { checkSheet } from "@/lib/guestlist";
import { defaultText } from "@/lib/outreach";
import { EMPTY_BOOK, splitKinds, splitName, withReplies, type Person } from "@/lib/sharedExpenses";
import { normalise } from "@/lib/validate";

const fns = [
  { id: "d1", name: "Fri", startsAt: "2027-02-19T12:00:00+05:30", catered: true, vegOnly: false },
  { id: "d2", name: "Sat", startsAt: "2027-02-20T12:00:00+05:30", catered: true, vegOnly: false },
];
const fact = (householdId: string, functionId: string, heads: number, nonveg: number, status: "yes" | "no" | "pending" = "yes") => ({ householdId, functionId, status, heads, veg: heads - nonveg, nonveg, cap: 4 });
const facts = [fact("a", "d1", 4, 2), fact("a", "d2", 3, 0), fact("b", "d1", 1, 0), fact("b", "d2", 0, 0, "no"), fact("c", "d1", 0, 0, "pending"), fact("c", "d2", 0, 0, "pending")];

describe("only the person invited", () => {
  it("counts one for each yes, non-veg if anyone in it was", () => {
    expect(asOnePerson(facts, fns).map((f) => [f.heads, f.veg, f.nonveg, f.cap])).toEqual([[1, 0, 1, 1], [1, 0, 1, 1], [1, 1, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]]);
  });
  it("shows the organiser the change first", () => {
    const c = toOnePerson({ kind: "trip", functions: fns, facts, names: new Map([["a", "Amit"]]), rates: { yesShowRate: 1, pendingShowRate: 0.5 } })!;
    expect(c).toMatchObject({ yes: 2, fewer: [{ id: "a", name: "Amit", said: 4, mixed: true }] });
    expect([c.from, c.to]).toEqual([7, 2.5].map(Math.round).map((n, i) => (i ? c.to : n)));
    expect(c.to).toBeLessThan(c.from);
    expect(toOnePerson({ kind: "trip", functions: fns, facts: facts.slice(4), names: new Map(), rates: { yesShowRate: 1, pendingShowRate: 0.5 } })).toBeNull();
  });
  it("never takes more than one from a reply", () => {
    const fn = { id: "d1", name: { en: "Fri", mr: null }, startsAt: fns[0].startsAt, venue: null, mapUrl: null, catered: true, vegOnly: false };
    const r = normalise([{ functionId: "d1", coming: true, heads: 4, veg: 2, arrivalSlot: null }], [fn], true);
    expect(!r.ok || r.answers[0].heads === 1).toBe(true);
  });
  it("leaves a count in the sheet out", () => {
    const o = { text: "Name\tGuest Count\nDesai\t4", functions: [{ id: "d1", name: { en: "Fri", mr: null } }], hostSide: null, existing: [], groups: [] };
    expect(checkSheet(o).rows[0].draft?.softCap).toBe(4);
    expect(checkSheet({ ...o, onePerson: true }).rows[0].draft?.softCap ?? null).toBeNull();
  });
  it("says who it is for, and nothing until the host has chosen", () => {
    expect(defaultText("invite", "trip", null, "person")).not.toBe(defaultText("invite", "trip", null, "family"));
    expect(defaultText("invite", "trip", null, null)).toBe(defaultText("invite", "trip", null));
    expect(forMessage({ name: "Amit", event: "Coorg", to: "person", link: "L" })).toContain("only for you");
  });
});

describe("its costs", () => {
  const p = (id: string, over: Partial<Person> = {}): Person => ({ id, size: 3, sizeOwn: true, nonveg: 2, host: id === "me", householdId: null, contactId: null, name: id, mobile: null, sharing: true, out: false, kept: 0, asked: false, askOwn: null, askSent: false, upi: null, ...over });
  it("counts everybody as one and remembers the sizes saved before", () => {
    const b = withReplies({ ...EMPTY_BOOK, people: [p("me"), p("x", { nonveg: 0 })] }, [], "Me", true);
    expect(b.one).toBe(true);
    expect(b.people.map((x) => [x.size, x.nonveg, x.was])).toEqual([
      [1, 1, { size: 3, sizeOwn: true, nonveg: 2 }],
      [1, 0, { size: 3, sizeOwn: true, nonveg: 0 }],
    ]);
  });
  it("offers one equal choice, and per family only where it was saved", () => {
    expect(splitKinds(true, true)).toEqual(["size", "veg", "exact", "none"]);
    expect(splitKinds(false, true, "equal")).toContain("equal");
    expect(splitKinds(true, false)).toContain("equal");
    expect(splitName("size", true)).toBe("Equally");
  });
});
