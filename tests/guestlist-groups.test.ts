import { describe, expect, it } from "vitest";
import { checkSheet, dropRows, editRows } from "../src/lib/guestlist";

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
  it("invites on WhatsApp when there is a mobile, else by hand", () => {
    const r = check("Name\tMobile\nDesai\t9876543210\nKhan\t");
    expect(r.rows.map((x) => x.draft?.inviteBy)).toEqual([
      { card: false, wa: true },
      { card: true, wa: false },
    ]);
  });
  it("takes corrections and leaves rows out", () => {
    const text = "Name\tMobile\tGroup\n\t123\tOffice\nKhan\t\t";
    expect(check(text).rows[0].unknownGroup).toBe("Office");
    expect(check(editRows(text, { 2: { name: "Desai", mobile: "9876543210", group: "Friends", cap: "3" } })).counts.new).toBe(2);
    const left = check(dropRows(text, [2]));
    expect(left.counts).toEqual({ new: 1, exists: 0, error: 0 });
    expect(left.rows[0].line).toBe(3);
  });
});
