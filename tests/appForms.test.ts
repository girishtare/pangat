import { describe, expect, it } from "vitest";
import { EVENT_LABEL, eventForm, familyForm, mergeEdit, mergeForm } from "../src/lib/appForms";

const was = familyForm({ nameEn: "Sameer", nameMr: null, mobile: "+919876543210", emails: ["a@b.co"], location: null, slipLang: "both", softCap: 2, notes: null, groupId: null, functionIds: ["b", "a"] });

describe("mergeForm", () => {
  it("keeps both people's changes when they changed different things", () => {
    const r = mergeForm(was, { ...was, place: "Pune" }, { ...was, count: "4", functionIds: ["a"] });
    expect(r).toEqual({ form: { ...was, place: "Pune", count: "4", functionIds: ["a"] }, clash: [] });
  });
  it("names what both changed to different things, and leaves it alone until asked", () => {
    expect(mergeForm(was, { ...was, name: "Sam", count: "3" }, { ...was, name: "Samir", count: "5" }).clash).toEqual(["name", "guest count"]);
  });
  it("doesn't clash on the same change, so a form can be sent again", () => {
    const now = { ...was, name: "Sam", functionIds: ["a"] };
    expect(mergeForm(was, now, now)).toEqual({ form: now, clash: [] });
  });
});

describe("mergeEdit", () => {
  const e = eventForm({ name: { en: "Reunion", mr: null }, cutoffAt: "2027-05-31T18:29:00Z", yesShowRate: 0.9, pendingShowRate: 0.4, contactPhone: { bride: null }, askArrival: false });
  it("reads the event's own times as India times and rates as whole percentages", () => {
    expect(e).toMatchObject({ name: "Reunion", closes: "2027-05-31", yes: "90", pending: "40" });
  });
  it("keeps another host's change to the event and names a clash in words", () => {
    expect(mergeEdit(EVENT_LABEL, { was: e, now: { ...e, yes: "80" } }, { ...e, name: "Batch reunion" })).toEqual({ form: { ...e, name: "Batch reunion", yes: "80" }, clash: [] });
    expect(mergeEdit(EVENT_LABEL, { was: e, now: { ...e, name: "A" } }, { ...e, name: "B" }).clash).toEqual([EVENT_LABEL.name]);
  });
});
