// What Create an event starts with, by kind (docs/features/event-kinds, stage 2;
// additional-features 1.3 and 2.2). Used by the form and by the server's check.

import { isValidDate, shiftDate } from "./events";
import { asksFor, CHOOSE_FOR, isInviteFor } from "./inviteFor";
import { MAX_PLAN, tripLength } from "./trip";

export const NEW_KINDS = ["wedding", "birthday", "housewarming", "get_together", "trip"] as const;
export type NewKind = (typeof NEW_KINDS)[number];

export function isNewKind(v: unknown): v is NewKind {
  return NEW_KINDS.includes(v as NewKind);
}

export const KIND_NAME: Record<string, string> = {
  wedding: "Wedding",
  birthday: "Birthday",
  housewarming: "Housewarming",
  get_together: "Get-together",
  trip: "Trip",
};

export type Food = "both" | "veg" | "none";

/** What guests can read besides English. */
export type SecondLang = "none" | "mr" | "hi";

/** The starting functions and groups in Hindi (a first draft, like the Marathi). */
const HINDI: Record<string, string> = {
  Haldi: "हल्दी",
  Wedding: "विवाह",
  Reception: "स्वागत समारोह",
  Mehendi: "मेहंदी",
  Sangeet: "संगीत",
  Party: "पार्टी",
  "Cake cutting": "केक काटना",
  Puja: "पूजा",
  Lunch: "दोपहर का भोजन",
  Dinner: "रात का खाना",
  Drinks: "पेय",
  Family: "परिवार",
  Friends: "मित्र",
  School: "स्कूल",
  Neighbours: "पड़ोसी",
};

/** A starting name in the event's second language; "" for none or a name of the host's own. */
export function defaultName(en: string, second: SecondLang | null, marathi: string): string {
  if (second === "hi") return HINDI[en] ?? "";
  return second === "mr" ? marathi : "";
}

export interface StartFunction {
  en: string;
  mr: string;
  /** Days from the event's date. */
  offset: number;
  time: string;
  food: Food;
  /** Ticked to start with; the others are extras. */
  on: boolean;
}

export interface Question {
  key: string;
  label: string;
  placeholder: string;
  /** Goes into the suggested name, so it must be filled in. */
  required?: boolean;
}

export interface KindSetup {
  heading: string;
  questions: Question[];
  dateLabel: string;
  cutoffDays: number;
  functions: StartFunction[];
  /** Guest groups (English, Marathi); a wedding has its two fixed sides instead. */
  groups: [string, string][];
  askArrival: boolean;
}

const fn = (en: string, mr: string, time: string, food: Food = "both", offset = 0, on = true): StartFunction => ({ en, mr, time, food, offset, on });

const FAMILY: [string, string] = ["Family", "कुटुंब"];
const FRIENDS: [string, string] = ["Friends", "मित्रपरिवार"];

export const KIND_SETUP: Record<NewKind, KindSetup> = {
  wedding: {
    heading: "Whose wedding is it?",
    questions: [
      { key: "bride", label: "Bride's name", placeholder: "Priya", required: true },
      { key: "groom", label: "Groom's name", placeholder: "Rohan", required: true },
    ],
    dateLabel: "Wedding date",
    cutoffDays: 15,
    functions: [
      fn("Haldi", "हळद", "10:00", "both", -1),
      fn("Wedding", "विवाह", "11:30"),
      fn("Reception", "स्वागत समारंभ", "19:00"),
      fn("Mehendi", "मेहंदी", "16:00", "both", -2, false),
      fn("Sangeet", "संगीत", "19:00", "both", -1, false),
    ],
    groups: [],
    askArrival: true,
  },
  birthday: {
    heading: "Whose birthday is it?",
    questions: [
      { key: "name", label: "Name", placeholder: "Aarav", required: true },
      { key: "turning", label: "Turning", placeholder: "5" },
      { key: "where", label: "Where", placeholder: "Kamala Hall, Thane" },
    ],
    dateLabel: "Party date",
    cutoffDays: 3,
    functions: [fn("Party", "पार्टी", "17:00"), fn("Cake cutting", "केक कापणे", "18:30", "none", 0, false)],
    groups: [FAMILY, FRIENDS, ["School", "शाळा"]],
    askArrival: false,
  },
  housewarming: {
    heading: "Whose new home is it?",
    questions: [
      { key: "family", label: "Family name", placeholder: "Kulkarni", required: true },
      { key: "where", label: "New address", placeholder: "Flat 702, Sahyadri, Baner" },
      { key: "map", label: "Map link", placeholder: "https://maps.app.goo.gl/…" },
    ],
    dateLabel: "Date",
    cutoffDays: 4,
    functions: [fn("Puja", "पूजा", "09:00", "none"), fn("Lunch", "दुपारचे जेवण", "12:30", "veg")],
    groups: [FAMILY, FRIENDS, ["Neighbours", "शेजारी"]],
    askArrival: true,
  },
  get_together: {
    heading: "What's the plan?",
    questions: [
      { key: "what", label: "What for", placeholder: "Class of 2001 reunion", required: true },
      { key: "where", label: "Where", placeholder: "Lake View, Lonavala" },
    ],
    dateLabel: "Date",
    cutoffDays: 5,
    functions: [fn("Dinner", "रात्रीचे जेवण", "19:30"), fn("Drinks", "पेयपान", "18:30", "none", 0, false)],
    groups: [],
    askArrival: false,
  },
  // Its days are its functions, made from the first and last day (src/lib/trip.ts).
  trip: {
    heading: "Where are you off to?",
    questions: [{ key: "where", label: "Where you're staying", placeholder: "Sea Breeze Villa, Alibaug" }],
    dateLabel: "First day",
    cutoffDays: 14,
    functions: [],
    groups: [],
    askArrival: false,
  },
};

/** The name guests see, from the answers; "" until there is enough to go on. */
export function suggestName(kind: NewKind, answers: Record<string, string>): string {
  const a = (k: string) => (answers[k] ?? "").replace(/\s+/g, " ").trim();
  if (kind === "wedding") return a("bride") && a("groom") ? `${a("bride")} & ${a("groom")}'s wedding` : "";
  if (kind === "birthday") {
    if (!a("name")) return "";
    return a("turning") ? `${a("name")} turns ${a("turning")}` : `${a("name")}'s birthday`;
  }
  if (kind === "housewarming") {
    const family = a("family").replace(/^the\s+/i, "").replace(/\s+family$/i, "");
    return family ? `The ${family} family's new home` : "";
  }
  return kind === "get_together" ? a("what") : "";
}

/**
 * When replies close by default: the usual days before; if that has passed, the
 * day before; for an event today, the day itself. `today` and the result are
 * YYYY-MM-DD.
 */
export function startCutoff(date: string, days: number, today: string): { date: string; late: boolean } {
  const usual = shiftDate(date, -days);
  if (usual >= today) return { date: usual, late: false };
  const dayBefore = shiftDate(date, -1);
  return { date: dayBefore >= today ? dayBefore : date, late: true };
}

export interface NewEventInput {
  kind: NewKind;
  answers: Record<string, string>;
  nameEn: string;
  nameMr: string;
  date: string;
  /** A trip's last day; its functions are its days. */
  last?: string;
  cutoff: string;
  functions: { en: string; mr: string; date: string; time: string; food: string; plan?: string }[];
  groups: string[];
  /** Who each invitation is for; undefined when the form doesn’t ask. */
  inviteFor?: string;
}

/** Everything that is wrong, together, with the boxes to outline. */
export function checkNewEvent(input: NewEventInput, today: string): { errors: string[]; fields: string[] } {
  const errors: string[] = [];
  const fields: string[] = [];
  const bad = (field: string, message?: string) => {
    fields.push(field);
    if (message && !errors.includes(message)) errors.push(message);
  };
  const setup = KIND_SETUP[input.kind];

  if (input.inviteFor !== undefined && asksFor(input.kind) && !isInviteFor(input.inviteFor)) bad("inviteFor", CHOOSE_FOR);
  const empty = setup.questions.filter((q) => q.required && !input.answers[q.key]?.trim());
  if (empty.length) {
    empty.forEach((q) => bad(q.key));
    errors.push(`Fill in: ${empty.map((q) => q.label.toLowerCase()).join(", ")}.`);
  }
  if (!input.nameEn) bad("nameEn", "Give it a name guests will see.");
  else if (input.nameEn.length > 120) bad("nameEn", "The name is too long (up to 120 characters).");
  if (input.nameMr.length > 120) bad("nameMr", "The Marathi name is too long (up to 120 characters).");

  if (!isValidDate(input.date) || input.date < today) bad("date", "Choose a date that is still to come.");
  else if (!isValidDate(input.cutoff)) bad("cutoff", "Choose when replies close.");
  else if (input.cutoff > input.date) bad("cutoff", "Replies must close before the event.");
  else if (input.cutoff < today) bad("cutoff", "Replies can't close in the past.");

  if (input.kind === "trip") {
    const length = tripLength(input.date, input.last ?? "");
    if (!length) {
      if (isValidDate(input.date)) bad("last", "Choose the last day.");
    } else if (!length.ok) bad("last", length.text);
    if (input.functions.some((f) => (f.plan ?? "").length > MAX_PLAN)) bad("plan", `Keep the plan for a day to ${MAX_PLAN} characters.`);
    if (input.functions.some((f) => !["both", "veg", "none"].includes(f.food))) bad("food", "Choose what food there is.");
  } else if (input.functions.length === 0) bad("functions", "Tick at least one thing that happens.");
  else if (input.functions.length > 15) bad("functions", "An event can have at most 15 functions.");
  // With no event date the days are empty too: that is already reported above.
  const dated = isValidDate(input.date);
  for (const f of input.kind === "trip" ? [] : input.functions) {
    if (!f.en || f.en.length > 60 || f.mr.length > 60) bad("functions", "Give each function a name (up to 60 characters).");
    if ((dated && !isValidDate(f.date)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time)) bad("functions", "Give each function a day and a time.");
    if (!["both", "veg", "none"].includes(f.food)) bad("functions", "Choose what food each function has.");
  }

  const map = input.answers.map?.trim();
  if (map && !/^https:\/\/\S{4,500}$/.test(map)) bad("map", "The map link must start with https://");
  if ((input.answers.where?.trim().length ?? 0) > 200) bad("where", "The place is too long.");

  if (input.groups.length > 6) bad("groups", "You can have up to 6 groups.");
  const names = input.groups.map((g) => g.toLowerCase());
  if (new Set(names).size !== names.length) bad("groups", "Two groups have the same name.");
  if (input.groups.some((g) => !g || g.length > 40)) bad("groups", "A group's name can be up to 40 characters.");

  return { errors, fields };
}
