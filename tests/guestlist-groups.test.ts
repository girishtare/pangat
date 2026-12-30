import { describe, expect, it } from "vitest";
import { checkSheet } from "../src/lib/guestlist";

const functions = [{ id: "f1", name: { en: "Party", mr: null } }];
const groups = [{ id: "g1", name: "Friends" }];
const check = (text: string) => checkSheet({ text, functions, hostSide: null, existing: [], groups });

describe("checkSheet without sides", () => {
  it("needs no side and takes a group", () => {
    const r = check("Name\tMobile\tFunctions\tGroup\nDesai\t9876543210\tParty\tfriends\nKhan\t\tParty\t");
    expect(r.problem).toBeNull();
    expect(r.rows.map((x) => [x.draft?.side, x.draft?.groupId])).toEqual([
      [null, "g1"],
      [null, null],
    ]);
  });
  it("refuses a group the event doesn't have", () => {
    expect(check("Name\tGroup\nDesai\tOffice").rows[0].errors[0]).toContain("Office");
  });
  it("sees the same name twice", () => {
    expect(check("Name\nDesai\nDesai").counts.error).toBe(1);
  });
});
