import { describe, expect, it } from "vitest";
import { partyHeadline, waitingFamilies } from "../src/lib/party";

const family = { id: "a", groupId: "g1", functionIds: ["f1", "f2"], replied: [] as string[], mobile: "+919800000001", invited: true };

describe("waitingFamilies", () => {
  it("says what to do for each", () => {
    const out = waitingFamilies(
      [
        family,
        { ...family, id: "b", invited: false },
        { ...family, id: "c", mobile: null },
        { ...family, id: "d", replied: ["f1"] },
        { ...family, id: "e", replied: ["f1", "f2"] },
      ],
      null,
    );
    expect(out.map((w) => [w.family.id, w.action])).toEqual([
      ["a", "remind"],
      ["b", "invite"],
      ["c", "mobile"],
      ["d", "remind"],
    ]);
  });
  it("keeps to the chosen group", () => {
    expect(waitingFamilies([family, { ...family, id: "b", groupId: null }], "g1")).toHaveLength(1);
  });
});

describe("partyHeadline", () => {
  it("speaks of the party", () => {
    expect(partyHeadline([{ name: "Party", catered: true, expected: 25 }], false)).toBe("Expect 25 at the party");
  });
  it("uses the function with food", () => {
    const fns = [
      { name: "Puja", catered: false, expected: 30 },
      { name: "Lunch", catered: true, expected: 19 },
    ];
    expect(partyHeadline(fns, false)).toBe("Expect 19 for lunch");
    expect(partyHeadline(fns, true)).toBe("19 were expected for lunch");
  });
});
