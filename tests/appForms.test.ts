import { describe, expect, it } from "vitest";
import { familyForm, mergeForm } from "../src/lib/appForms";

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
