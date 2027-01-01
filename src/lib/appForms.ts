import type { AppEdit, AppEventForm, AppFamilyForm, AppFunctionForm, AppSeen, AppTripForm } from "./appApi";
import { isoToIstInput } from "./events";
import type { Food } from "./newEvent";
import { dateOf } from "./trip";
import type { Bilingual, ResponseRecord } from "./types";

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

export const seenOf = (replies: Pick<ResponseRecord, "functionId" | "updatedAt">[]): AppSeen => Object.fromEntries(replies.map((r) => [r.functionId, r.updatedAt]));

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
 * Puts one person's changes on top of what is there now. Only what they
 * changed is changed, so two people editing different things both keep theirs.
 * `clash`: what both changed, to different things.
 */
export function mergeEdit<T extends object>(label: Record<keyof T, string>, { was, now }: AppEdit<T>, current: T): { form: T; clash: string[] } {
  const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const keys = (Object.keys(label) as (keyof T)[]).filter((k) => k in now && !same(was[k], now[k]));
  return {
    form: { ...current, ...Object.fromEntries(keys.map((k) => [k, now[k]])) },
    clash: keys.filter((k) => !same(was[k], current[k]) && !same(now[k], current[k])).map((k) => label[k]),
  };
}
export const mergeForm = (was: AppFamilyForm, now: AppFamilyForm, current: AppFamilyForm) => mergeEdit(LABEL, { was, now }, current);

/* ---------- Event settings ---------- */

export const eventForm = (e: { name: Bilingual; cutoffAt: string; yesShowRate: number; pendingShowRate: number; contactPhone: { bride: string | null }; askArrival: boolean }): AppEventForm => ({
  name: e.name.en,
  nameMr: e.name.mr ?? "",
  closes: dateOf(e.cutoffAt),
  contact: e.contactPhone.bride ?? "",
  askArrival: e.askArrival,
  yes: String(Math.round(e.yesShowRate * 100)),
  pending: String(Math.round(e.pendingShowRate * 100)),
});

interface Fn {
  name: Bilingual;
  startsAt: string;
  venue: string | null;
  mapUrl: string | null;
  catered: boolean;
  vegOnly: boolean;
  plan: string | null;
}
const foodOf = (f: Fn): Food => (!f.catered ? "none" : f.vegOnly ? "veg" : "both");

export const functionForm = (f: Fn): AppFunctionForm => {
  const [date, time] = isoToIstInput(f.startsAt).split("T");
  return { name: f.name.en, nameMr: f.name.mr ?? "", date, time, venue: f.venue ?? "", map: f.mapUrl ?? "", food: foodOf(f) };
};

/** From its days, first to last. */
export const tripForm = (days: Fn[]): AppTripForm => ({
  first: dateOf(days[0].startsAt),
  last: dateOf(days[days.length - 1].startsAt),
  venue: days[0].venue ?? "",
  map: days[0].mapUrl ?? "",
  food: foodOf(days[0]),
  plans: Object.fromEntries(days.filter((d) => d.plan).map((d) => [dateOf(d.startsAt), d.plan!])),
});

export const EVENT_LABEL: Record<keyof AppEventForm, string> = {
  name: "name",
  nameMr: "name in the second language",
  closes: "day replies close",
  contact: "number guests can call",
  askArrival: "arrival question",
  yes: "share of yeses who come",
  pending: "share of the others who come",
};
export const FUNCTION_LABEL: Record<keyof AppFunctionForm, string> = { name: "name", nameMr: "name in the second language", date: "date", time: "time", venue: "place", map: "map link", food: "food" };
export const TRIP_LABEL: Record<keyof AppTripForm, string> = { first: "first day", last: "last day", venue: "place", map: "map link", food: "food", plans: "plans for the days" };
