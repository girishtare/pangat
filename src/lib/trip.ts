// A trip is an event over several days (owner, 31 Dec; design approved the same day).
// Each day is one of the event's functions, named after its date ("Fri 19 Feb") and
// kept at noon, so invites, replies and headcounts work per day as they always do.
// Pure helpers; dates are YYYY-MM-DD in India time.

import { isValidDate, isoToIstInput, istInputToIso, shiftDate } from "./events";
import { localeOf } from "./i18n";
import type { Lang } from "./types";
import { dayOfDate } from "./when";

export const MIN_TRIP_DAYS = 2;
export const MAX_TRIP_DAYS = 14;
export const MAX_PLAN = 80;

export const dateOf = (iso: string) => isoToIstInput(iso).slice(0, 10);

/** Every date from the first day to the last; stops one past the limit, so a long trip can be told apart. */
export function tripDates(first: string, last: string): string[] {
  const out: string[] = [];
  if (!isValidDate(first) || !isValidDate(last)) return out;
  for (let d = first; d <= last && out.length <= MAX_TRIP_DAYS; d = shiftDate(d, 1)) out.push(d);
  return out;
}

/** "3 days, 2 nights", or what is wrong with the dates. Null until both are filled in. */
export function tripLength(first: string, last: string): { ok: boolean; text: string } | null {
  if (!isValidDate(first) || !isValidDate(last)) return null;
  const days = tripDates(first, last).length;
  if (days === 0) return { ok: false, text: "The last day can't be before the first." };
  if (days < MIN_TRIP_DAYS) return { ok: false, text: "One day only. A get-together fits better." };
  if (days > MAX_TRIP_DAYS) return { ok: false, text: `A trip can be up to ${MAX_TRIP_DAYS} days.` };
  return { ok: true, text: `${days} days, ${days - 1} ${days === 2 ? "night" : "nights"}` };
}

/** "Fri 19 Feb", or the same in the event's second language. */
export function tripDayName(date: string, lang: Lang = "en"): string {
  if (lang === "en") return dayOfDate(date);
  return new Intl.DateTimeFormat(localeOf(lang), { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${date}T12:00:00+05:30`));
}

/** A day as create_event and change_trip_dates take it. */
export function tripDay(date: string, second: Lang | null) {
  return { nameEn: tripDayName(date), nameMr: second && second !== "en" ? tripDayName(date, second) : null, startsAt: istInputToIso(`${date}T12:00`)! };
}

/** "Fri 19 to Sun 21 Feb"; "long" months for guests: "Fri 19 to Sun 21 February". */
export function tripRange(startTimes: string[], lang: Lang = "en", month: "short" | "long" = "short"): string | null {
  if (startTimes.length === 0) return null;
  const sorted = [...startTimes].map((s) => new Date(s)).sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const format = new Intl.DateTimeFormat(localeOf(lang), { weekday: "short", day: "numeric", month, timeZone: "Asia/Kolkata" });
  if (lang !== "en") return format.formatRange(first, last);
  const parts = (d: Date) => Object.fromEntries(format.formatToParts(d).map((p) => [p.type, p.value]));
  const a = parts(first);
  const b = parts(last);
  if (dateOf(first.toISOString()) === dateOf(last.toISOString())) return `${a.weekday} ${a.day} ${a.month}`;
  return `${a.weekday} ${a.day}${a.month === b.month ? "" : ` ${a.month}`} to ${b.weekday} ${b.day} ${b.month}`;
}

/* ---------- A family's reply ---------- */

/** What the reply page holds while a family chooses. */
export interface TripAnswer {
  /** How many come, when it's the same number every day. */
  count: number;
  /** Ticked days, by function id. */
  on: Record<string, boolean>;
  /** People per day, once they say it differs; null while it's the same number. */
  each: Record<string, number> | null;
  /** Asked once; a day with fewer people has at most that many. */
  nonveg: number;
}

interface DayReply {
  functionId: string;
  status: "yes" | "no";
  heads: number;
  nonveg: number;
}

/** Their earlier reply, or everyone on every day. A day added since they replied starts unticked. */
export function startTripAnswer(dayIds: string[], replies: DayReply[], usual: number): TripAnswer {
  const heads = new Map(replies.filter((r) => r.status === "yes" && dayIds.includes(r.functionId)).map((r) => [r.functionId, r.heads]));
  const most = Math.max(0, ...heads.values());
  if (most === 0) return { count: usual, on: Object.fromEntries(dayIds.map((id) => [id, true])), each: null, nonveg: 0 };
  const same = [...heads.values()].every((h) => h === most);
  return {
    count: most,
    on: Object.fromEntries(dayIds.map((id) => [id, heads.has(id)])),
    each: same ? null : Object.fromEntries(dayIds.map((id) => [id, heads.get(id) ?? 0])),
    nonveg: Math.max(0, ...replies.map((r) => r.nonveg)),
  };
}

/** People on each day, in the order of the days. */
export function tripHeads(a: TripAnswer, dayIds: string[]): number[] {
  return dayIds.map((id) => (a.each ? (a.each[id] ?? 0) : a.on[id] ? a.count : 0));
}

/** One answer per day, ready to send. */
export function tripAnswers(a: TripAnswer, dayIds: string[]) {
  return tripHeads(a, dayIds).map((heads, i) => ({
    functionId: dayIds[i],
    coming: heads > 0,
    heads,
    veg: heads - Math.min(heads, a.nonveg),
    arrivalSlot: null,
  }));
}

/* ---------- Home ---------- */

/** One family's people per day; null = no reply for that day. */
export type TripFamily = (number | null)[];

/** People sleeping over between each day and the next: someone there on both days. */
export function nightCounts(families: TripFamily[], days: number): number[] {
  return Array.from({ length: Math.max(0, days - 1) }, (_, i) => families.reduce((sum, f) => sum + Math.min(f[i] ?? 0, f[i + 1] ?? 0), 0));
}

/** The day that expects the most people (the first of them, if two are as full), and what to call it. */
export function fullestDay(days: { startsAt: string; expected: number }[]): { expected: number; when: string } {
  const top = days.reduce((a, b) => (b.expected > a.expected ? b : a));
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }).format(new Date(top.startsAt));
  // Two Saturdays in one trip: say which.
  const twice = days.filter((d) => new Date(d.startsAt).getUTCDay() === new Date(top.startsAt).getUTCDay()).length > 1;
  return { expected: top.expected, when: twice ? dayOfDate(dateOf(top.startsAt)) : weekday };
}

/** "Expect 14 on Saturday". */
export function tripHeadline(days: { startsAt: string; expected: number }[], over: boolean): string {
  const { expected, when } = fullestDay(days);
  const n = expected.toLocaleString("en-IN");
  return over ? `${n} ${expected === 1 ? "was" : "were"} expected on ${when}` : `Expect ${n} on ${when}`;
}

/** "Fri 2, Sat 4, Sun 4" when a family's days differ; null when they are there in the same number every day. */
export function daysLine(days: { name: string; heads: number }[]): string | null {
  if (days.length === 0 || days.every((d) => d.heads === days[0].heads)) return null;
  // Over a week the weekday alone could be either of two days.
  const label = (name: string) => (days.length > 7 ? name : name.split(" ")[0]);
  return days.filter((d) => d.heads > 0).map((d) => `${label(d.name)} ${d.heads}`).join(", ");
}

/* ---------- Changing the dates ---------- */

/** What new dates do to the replies, in words, before anything is saved (migration 0041 does the same). */
export function dateChangeNotes(before: string[], after: string[], families: { name: string; yes: string[]; replied: boolean }[]): { title: string; detail: string }[] {
  const added = after.filter((d) => !before.includes(d));
  const gone = before.filter((d) => !after.includes(d));
  if (added.length === 0 && gone.length === 0) return [];
  const list = (d: string[]) => (d.length <= 3 ? join(d.map((x) => dayOfDate(x))) : `${dayOfDate(d[0])} to ${dayOfDate(d[d.length - 1])}`);
  const replied = families.filter((f) => f.replied);
  if (gone.length === before.length) {
    return [
      {
        title: "Every day is new",
        detail: replied.length ? `All replies are dropped, so ${people(replied.map((f) => f.name))} ${replied.length === 1 ? "goes" : "go"} back to waiting.` : "Nobody has replied yet, so nothing is lost.",
      },
    ];
  }
  const notes: { title: string; detail: string }[] = [];
  const yes = families.filter((f) => f.yes.length > 0);
  const lost = yes.filter((f) => f.yes.every((d) => gone.includes(d)));
  if (added.length) {
    const kept = yes.length - lost.length;
    notes.push({
      title: `${list(added)} ${added.length === 1 ? "is" : "are"} new`,
      detail: kept
        ? `The ${kept === 1 ? "family" : `${kept} families`} who said yes ${kept === 1 ? "hasn't" : "haven't"} answered for ${added.length === 1 ? "it" : "them"} yet. Their other days stay as they are, and you can send each a reminder.`
        : "Nobody has said yes yet, so there is nothing to ask again.",
    });
  }
  if (gone.length) {
    const drop = gone.length === 1 ? "Replies for that day are dropped." : "Replies for those days are dropped.";
    notes.push({
      title: `${list(gone)} ${gone.length === 1 ? "goes" : "go"}`,
      detail: lost.length
        ? `${drop} ${people(lost.map((f) => f.name))} had no other day, so they go back to waiting.`
        : `${drop} ${yes.length ? "Everyone who said yes still has another day." : ""}`.trim(),
    });
  }
  return notes;
}

const join = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const people = (names: string[]) => (names.length <= 4 ? join(names) : `${names.length} families`);
