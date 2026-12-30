import { describe, expect, it } from "vitest";
import { factsFor, familyLabel, otherSide, scopeLabel, scopesFor, sideBadge, sideName } from "@/lib/sides";
import type { InviteFact } from "@/lib/types";

const fact = (householdId: string, side: "bride" | "groom"): InviteFact => ({
  householdId,
  side,
  functionId: "fn-wedding",
  status: "pending",
  heads: 0,
  veg: 0,
  nonveg: 0,
  cap: null,
});

const facts = [fact("a", "bride"), fact("b", "bride"), fact("c", "groom")];

describe("dashboard sections by side", () => {
  it("shows a one-side host only their side", () => {
    expect(scopesFor("bride", facts)).toEqual(["bride"]);
    expect(scopesFor("groom", facts)).toEqual(["groom"]);
  });

  it("shows a both-sides host the total, then each side", () => {
    expect(scopesFor(null, facts)).toEqual(["both", "bride", "groom"]);
  });

  it("skips the total when only one side has guests", () => {
    expect(scopesFor(null, [fact("a", "groom")])).toEqual(["groom"]);
    expect(scopesFor(null, [])).toEqual(["both"]);
  });

  it("filters facts by section", () => {
    expect(factsFor("bride", facts).map((f) => f.householdId)).toEqual(["a", "b"]);
    expect(factsFor("both", facts)).toHaveLength(3);
  });

  it("labels sections in plain English", () => {
    expect(scopeLabel("groom")).toBe("Groom's side");
    expect(scopeLabel("both")).toBe("Both sides");
  });
});

describe("side or group", () => {
  const groups = [{ id: "g1", name: { en: "Friends", mr: null } }];

  it("names a side, and calls no side both", () => {
    expect(sideName("bride")).toBe("Bride's side");
    expect(sideName(null)).toBe("Both sides");
    expect(sideBadge("groom")).toBe("badge-groom");
    expect(sideBadge(null)).toBe("badge-no");
    expect(otherSide("bride")).toBe("groom");
  });

  it("lists a wedding family by side and any other by group", () => {
    expect(familyLabel({ side: "groom" }, groups)).toBe("Groom's side");
    expect(familyLabel({ side: null, groupId: "g1" }, groups)).toBe("Friends");
    expect(familyLabel({ side: null, groupId: null }, groups)).toBeNull();
    expect(familyLabel({ side: null, groupId: "gone" }, groups)).toBeNull();
  });
});
