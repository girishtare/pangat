import type { AppFamilyForm, AppSeen } from "./appApi";
import type { ResponseRecord } from "./types";

// The app's edit forms: what they start from, and what to do when someone else
// changed the same family meanwhile. Used by the server and the app.

export const familyForm = (h: {
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  emails: string[];
  location: string | null;
  slipLang: AppFamilyForm["lang"];
  softCap: number | null;
  notes: string | null;
  groupId?: string | null;
  functionIds: string[];
}): AppFamilyForm => ({
  name: h.nameEn,
  nameMr: h.nameMr ?? "",
  mobile: h.mobile ?? "",
  email: h.emails.join(", "),
  place: h.location ?? "",
  lang: h.slipLang,
  count: h.softCap === null ? "" : String(h.softCap),
  notes: h.notes ?? "",
  groupId: h.groupId ?? "",
  functionIds: [...h.functionIds].sort(),
});

export const seenOf = (replies: ResponseRecord[]): AppSeen => Object.fromEntries(replies.map((r) => [r.functionId, r.updatedAt]));

const LABEL: Record<keyof AppFamilyForm, string> = {
  name: "name",
  nameMr: "name in the second language",
  mobile: "mobile",
  email: "email",
  place: "location",
  lang: "language",
  count: "guest count",
  notes: "notes",
  groupId: "group",
  functionIds: "functions",
};

/**
 * Puts one person's changes on top of the family as it is now. Only what they
 * changed is changed, so two people editing different things both keep theirs.
 * `clash`: what both changed, to different things.
 */
export function mergeForm(was: AppFamilyForm, now: AppFamilyForm, current: AppFamilyForm): { form: AppFamilyForm; clash: string[] } {
  const same = (a: unknown, b: unknown) => String(a) === String(b);
  const keys = (Object.keys(LABEL) as (keyof AppFamilyForm)[]).filter((k) => !same(was[k], now[k]));
  return {
    form: { ...current, ...Object.fromEntries(keys.map((k) => [k, now[k]])) },
    clash: keys.filter((k) => !same(was[k], current[k]) && !same(now[k], current[k])).map((k) => LABEL[k]),
  };
}
