// The second language an event's guests can read besides English (owner, 31 Dec).
// Stored text in "the second language" keeps its old Marathi names in the database
// and the code (name_mr, slip_lang "mr", {name_mr}): an event has only one.

export type SecondCode = "mr" | "hi";

export const SECOND_LANGUAGES: Record<SecondCode, { name: string; own: string }> = {
  mr: { name: "Marathi", own: "मराठी" },
  hi: { name: "Hindi", own: "हिन्दी" },
};

/** The stored value of events.second_lang; anything unknown (or not yet migrated) is Marathi. */
export function toSecondCode(v: unknown): SecondCode | null {
  return v === null ? null : v === "hi" ? "hi" : "mr";
}

/** Weddings also need slips and cards in the language: Marathi only, for now. */
export function languagesFor(eventKind: string): SecondCode[] {
  return eventKind === "wedding" ? ["mr"] : ["mr", "hi"];
}
