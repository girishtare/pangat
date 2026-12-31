// The one place that says which side or group a family belongs to. A wedding
// has the two sides; other kinds of event have groups instead (stage 1 of
// docs/features/event-kinds/event-kinds-brief.md).

import type { Bilingual, InviteFact, Side } from "./types";

export const SIDES = ["bride", "groom"] as const;

export const SIDE_NAME: Record<Side, string> = { bride: "Bride's side", groom: "Groom's side" };
/** As it reads inside a sentence: "also on the bride's side". */
export const SIDE_IN_TEXT: Record<Side, string> = { bride: "bride's side", groom: "groom's side" };
export const SIDE_SHORT: Record<Side, string> = { bride: "Bride", groom: "Groom" };
export const SIDE_POSSESSIVE: Record<Side, string> = { bride: "Bride's", groom: "Groom's" };

/** Only a wedding has a bride's and a groom's side. */
export const hasSides = (event: { kind: string }): boolean => event.kind === "wedding";

export function otherSide(side: Side): Side {
  return side === "bride" ? "groom" : "bride";
}

/** The side's name; no side means both (the owner, or a co-owner of both). */
export function sideName(side: Side | null): string {
  return side ? SIDE_NAME[side] : "Both sides";
}

export function sideBadge(side: Side | null): "badge-bride" | "badge-groom" | "badge-no" {
  return side ? (`badge-${side}` as const) : "badge-no";
}

export interface Group {
  id: string;
  name: Bilingual;
}

/**
 * The label a family is listed under: its side on a wedding, its group on any
 * other event, or nothing when it has neither.
 */
export function familyLabel(family: { side: Side | null; groupId?: string | null }, groups: Group[] = []): string | null {
  if (family.side) return SIDE_NAME[family.side];
  return groups.find((g) => g.id === family.groupId)?.name.en ?? null;
}

/** A dashboard section: one side, or both together. */
export type Scope = "both" | Side;

export function scopeLabel(scope: Scope): string {
  return sideName(scope === "both" ? null : scope);
}

/**
 * Sections to show a host. A one-side host sees only their side. A host of
 * both sides sees the combined total first, then each side that has guests.
 * (Row-level security has already removed rows the host may not see; this
 * only decides how to lay out what is left.)
 */
export function scopesFor(hostSide: Side | null, facts: InviteFact[]): Scope[] {
  if (hostSide) return [hostSide];
  const present = SIDES.filter((s) => facts.some((f) => f.side === s));
  return present.length > 1 ? ["both", ...present] : present.length === 1 ? [present[0]] : ["both"];
}

export function factsFor(scope: Scope, facts: InviteFact[]): InviteFact[] {
  return scope === "both" ? facts : facts.filter((f) => f.side === scope);
}
