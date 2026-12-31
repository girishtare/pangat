import { describe, expect, it } from "vitest";
import { isAmong, matchesSearch, planCopy, readContact, readGroupName, toggleGroup, type Contact, type Family } from "../src/lib/contacts";

const contact = (o: Partial<Contact>): Contact => ({ id: "c", nameEn: "Joshi family", nameMr: null, mobile: null, location: null, guestCount: null, groupIds: [], emails: [], ...o });
const family = (o: Partial<Family>): Family => ({ nameEn: "Joshi family", nameMr: null, mobile: null, location: null, softCap: null, group: null, emails: [], ...o });
const raw = { name: " Joshi   family ", nameMr: "", mobile: "+91 98765 43210", location: "", count: "", emails: "", groupIds: ["a", "a"] };

describe("readContact", () => {
  it("tidies what was typed", () => {
    expect(readContact(raw)).toEqual({
      ok: true,
      value: { nameEn: "Joshi family", nameMr: null, mobile: "+919876543210", location: null, guestCount: null, emails: [], groupIds: ["a"] },
    });
  });
  it("refuses a missing name, a short mobile and an odd count", () => {
    expect(readContact({ ...raw, name: " " })).toMatchObject({ ok: false, error: "Type a name." });
    expect(readContact({ ...raw, mobile: "+91 98765" }).ok).toBe(false);
    for (const count of ["0", "31", "2.5", "x"]) expect(readContact({ ...raw, count }).ok).toBe(false);
  });
});

describe("readGroupName", () => {
  const groups = [{ id: "f", name: "Family" }];
  it("refuses a second group of the same name, but lets a group keep its own", () => {
    expect(readGroupName("family", groups, null)).toMatchObject({ ok: false, error: "Family is already one of your groups." });
    expect(readGroupName("FAMILY", groups, "f")).toEqual({ ok: true, name: "FAMILY" });
  });
});

describe("matchesSearch", () => {
  const c = contact({ nameMr: "जोशी परिवार", mobile: "+919876543210", location: "Thane" });
  it("finds by either name, place and digits", () => {
    for (const q of ["josh", "जोशी", "thane", "98765 432", ""]) expect(matchesSearch(c, q)).toBe(true);
    for (const q of ["rane", "11"]) expect(matchesSearch(c, q)).toBe(false);
  });
});

describe("isAmong", () => {
  it("goes by mobile, or by name when nothing tells them apart", () => {
    const list = [{ nameEn: "Joshi Family", mobile: "+919876543210", location: "Pune" }];
    expect(isAmong({ nameEn: "Someone else", mobile: "+919876543210", location: null }, list)).toBe(true);
    expect(isAmong({ nameEn: "Joshi family", mobile: null, location: null }, list)).toBe(true);
    expect(isAmong({ nameEn: "Joshi family", mobile: "+919876500000", location: null }, list)).toBe(false);
    expect(isAmong({ nameEn: "Joshi family", mobile: null, location: "Thane" }, list)).toBe(false);
  });
});

describe("planCopy", () => {
  it("skips saved families and copies a shared mobile once", () => {
    const plan = planCopy(
      [family({ mobile: "+919876543210" }), family({ nameEn: "Rane", mobile: "+919000000001" }), family({ nameEn: "Rane (groom)", mobile: "+919000000001" }), family({ nameEn: "Shah" })],
      [contact({ mobile: "+919876543210" })],
    );
    expect(plan.fresh.map((f) => f.nameEn)).toEqual(["Rane", "Shah"]);
    expect([plan.saved, plan.repeated]).toEqual([1, 1]);
  });
});

describe("toggleGroup", () => {
  const people = [
    { id: "1", groupIds: ["soc", "sch"], there: false },
    { id: "2", groupIds: ["soc"], there: false },
    { id: "3", groupIds: ["soc"], there: true },
    { id: "4", groupIds: [], there: false },
  ];
  it("adds each once, leaves out those on the list, and keeps who is still in a ticked group", () => {
    const one = toggleGroup(people, { groups: [], ticked: ["4"] }, "soc");
    expect(one.ticked).toEqual(["4", "1", "2"]);
    const two = toggleGroup(people, one, "sch");
    expect(two.ticked).toEqual(["4", "1", "2"]);
    expect(toggleGroup(people, two, "soc")).toEqual({ groups: ["sch"], ticked: ["4", "1"] });
  });
  it("has a group for those in none", () => {
    expect(toggleGroup(people, { groups: [], ticked: [] }, "").ticked).toEqual(["4"]);
  });
});
