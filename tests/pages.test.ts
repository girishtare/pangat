import { describe, expect, it } from "vitest";
import { pageShown } from "../src/lib/pages";

const on = { useSlips: true, useNumbers: true, useExpenses: true };
const all = ["dashboard", "guests", "whatsapp", "slips", "expenses", "todo", "numbers", "settings", "admin"];

describe("pageShown", () => {
  it("gives a wedding every page", () => {
    expect(all.filter((p) => pageShown({ kind: "wedding", ...on }, p))).toEqual(all);
  });
  it("gives other kinds Home, Guests, Expenses and Event settings", () => {
    expect(all.filter((p) => pageShown({ kind: "birthday", ...on }, p))).toEqual(["dashboard", "guests", "whatsapp", "expenses", "settings"]);
    // Made before 31 Dec: saved with Expenses off, and shown all the same.
    expect(pageShown({ kind: "social", ...on, useExpenses: false }, "expenses")).toBe(true);
  });
  it("hides a switched-off page on a wedding", () => {
    expect(pageShown({ kind: "wedding", ...on, useSlips: false }, "slips")).toBe(false);
    expect(pageShown({ kind: "wedding", ...on, useExpenses: false }, "expenses")).toBe(false);
  });
});
