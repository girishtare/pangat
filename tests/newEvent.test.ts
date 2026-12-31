import { describe, expect, it } from "vitest";
import { checkNewEvent, KIND_SETUP, startCutoff, suggestName, type NewEventInput } from "@/lib/newEvent";

describe("suggestName", () => {
  it("builds the name for each kind", () => {
    expect(suggestName("wedding", { bride: "Priya", groom: "Rohan" })).toBe("Priya & Rohan's wedding");
    expect(suggestName("birthday", { name: "Aarav", turning: "5" })).toBe("Aarav turns 5");
    expect(suggestName("birthday", { name: "Aarav" })).toBe("Aarav's birthday");
    expect(suggestName("housewarming", { family: "The Kulkarni family" })).toBe("The Kulkarni family's new home");
    expect(suggestName("get_together", { what: "Class of 2001 reunion" })).toBe("Class of 2001 reunion");
    expect(suggestName("wedding", { bride: "Priya" })).toBe("");
  });
});

describe("startCutoff", () => {
  it("uses the usual days, else the day before, else the day itself", () => {
    expect(startCutoff("2027-03-20", 3, "2027-01-01")).toEqual({ date: "2027-03-17", late: false });
    expect(startCutoff("2027-03-20", 3, "2027-03-18")).toEqual({ date: "2027-03-19", late: true });
    expect(startCutoff("2027-03-20", 3, "2027-03-20")).toEqual({ date: "2027-03-20", late: true });
  });
});

describe("checkNewEvent", () => {
  const ok: NewEventInput = {
    kind: "birthday",
    answers: { name: "Aarav" },
    nameEn: "Aarav turns 5",
    nameMr: "",
    date: "2027-03-20",
    cutoff: "2027-03-17",
    functions: [{ en: "Party", mr: "पार्टी", date: "2027-03-20", time: "17:00", food: "both" }],
    groups: KIND_SETUP.birthday.groups.map(([en]) => en),
  };
  it("accepts a filled-in form", () => {
    expect(checkNewEvent(ok, "2027-01-01").errors).toEqual([]);
  });
  it("lists every missing field and a past date together", () => {
    const r = checkNewEvent({ ...ok, answers: {}, nameEn: "", date: "2026-01-01", functions: [] }, "2027-01-01");
    expect(r.errors).toEqual(["Fill in: name.", "Give it a name guests will see.", "Choose a date that is still to come.", "Tick at least one thing that happens."]);
  });
  it("doesn't also complain about function days when there is no date", () => {
    const r = checkNewEvent({ ...ok, date: "", functions: [{ ...ok.functions[0], date: "" }] }, "2027-01-01");
    expect(r.errors).toEqual(["Choose a date that is still to come."]);
  });
  it("refuses a late cut-off and too many groups", () => {
    expect(checkNewEvent({ ...ok, cutoff: "2027-03-21" }, "2027-01-01").errors).toEqual(["Replies must close before the event."]);
    expect(checkNewEvent({ ...ok, groups: ["a", "b", "c", "d", "e", "f", "g"] }, "2027-01-01").errors).toEqual(["You can have up to 6 groups."]);
  });
});

describe("checkNewEvent for a trip", () => {
  const trip: NewEventInput = {
    kind: "trip",
    answers: { what: "Lonavala with the Joshis" },
    nameEn: "Lonavala with the Joshis",
    nameMr: "",
    date: "2027-02-19",
    last: "2027-02-21",
    cutoff: "2027-02-05",
    functions: ["2027-02-19", "2027-02-20", "2027-02-21"].map((date) => ({ en: "Day", mr: "", date, time: "12:00", food: "both" as const, plan: "Trek" })),
    groups: [],
  };
  it("takes 2 to 14 days", () => {
    expect(checkNewEvent(trip, "2027-01-01").errors).toEqual([]);
    expect(checkNewEvent({ ...trip, last: trip.date }, "2027-01-01").errors).not.toEqual([]);
    expect(checkNewEvent({ ...trip, last: "2027-03-05" }, "2027-01-01").errors).not.toEqual([]);
  });
});
