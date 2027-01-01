// What the Android app (mobile/) gets from /api/app. Types only, shared by the
// server and the app, so a change on one side shows up as an error on the other.
// Installed apps can't be updated from here: add fields, don't rename or remove
// them, or raise MIN_APP so older apps ask for an update.

import type { Expense, Settlement } from "./expenses";
import type { Coming } from "./friends";
import type { SharedBook } from "./sharedExpenses";
import type { ArrivalSlot, HouseholdView, InviteFact, ResponseRecord, Side } from "./types";

/** The oldest app that still understands these answers (versionCode in mobile/app.config.json). */
export const MIN_APP = 1;

export interface AppSession {
  access: string;
  refresh: string;
  /** Seconds since 1970. */
  expiresAt: number;
  email: string;
}

export type AppAnswer<T> = ({ ok: true } & T) | { ok: false; error: string };

export interface AppEventCard {
  slug: string;
  name: string;
  kind: string;
  /** "host" opens the host's pages, "guest" the friend's. */
  as: "host" | "guest";
  /** "Hosting", "Co-owner · Bride's side", "Invited". */
  badge: string;
  startsAt: string | null;
  when: string | null;
  line: { text: string; owes: boolean } | null;
}

export interface AppEvents {
  email: string;
  minApp: number;
  events: AppEventCard[];
}

export interface AppFunction {
  id: string;
  name: string;
  startsAt: string;
  venue: string | null;
  mapUrl: string | null;
  plan: string | null;
  catered: boolean;
  vegOnly: boolean;
}

export interface AppFamily {
  id: string;
  name: string;
  /** Their side or group. */
  label: string | null;
  place: string | null;
  mobile: string | null;
  emails: string[];
  notes: string | null;
  count: number | null;
  functionIds: string[];
  replied: string[];
  invited: boolean;
  /** When an invitation was last sent from Pangat. */
  invitedAt: string | null;
  link: string;
  /** What the forms start from; left out where the app can't change anything. */
  form?: AppFamilyForm;
  replies?: ResponseRecord[];
}

/** A family as its form holds it: text as typed, "" for nothing. */
export interface AppFamilyForm {
  name: string;
  /** In the event's second language. */
  nameMr: string;
  mobile: string;
  /** Up to two, with a comma between. */
  email: string;
  place: string;
  lang: "both" | "en" | "mr";
  /** "" or 1 to 30. */
  count: string;
  notes: string;
  groupId: string;
  /** Sorted. */
  functionIds: string[];
}

export interface AppHostEvent {
  as: "host";
  slug: string;
  name: string;
  kind: string;
  side: Side | null;
  owner: boolean;
  cutoffAt: string;
  yesShowRate: number;
  pendingShowRate: number;
  functions: AppFunction[];
  facts: InviteFact[];
  families: AppFamily[];
  /** Set when the host can change the guest list here; weddings are changed on the website. */
  edit?: { askArrival: boolean; secondLang: "mr" | "hi" | null; groups: { id: string; name: string }[]; emails: boolean };
  /** The owner's only; null for co-owners. */
  costs: { is: "wedding"; expenses: Expense[]; settlements: Settlement[] } | { is: "shared"; book: SharedBook; advances: boolean } | null;
}

export interface AppGuestEvent {
  as: "guest";
  slug: string;
  name: string;
  kind: string;
  hostName: string;
  family: { id: string; name: string };
  functions: AppFunction[];
  reply: { functionId: string; heads: number; nonveg: number }[];
  /** What their reply page holds. */
  form?: HouseholdView;
  /** Where they reply; needs no sign-in. */
  replyUrl: string;
  /** People per function; null: the host keeps it private. */
  heads: Record<string, number> | null;
  /** Null: the host keeps it private. */
  coming: Coming[] | null;
  members: { name: string; asking: boolean; you: boolean }[];
  /** Null: the host keeps it private. */
  costs: { book: SharedBook; me: string | null; advances: boolean } | null;
}

export type AppEvent = AppHostEvent | AppGuestEvent;

/* ---------- Changes ---------- */

/** When each part of a reply was last saved, as this phone last saw it (function id → updatedAt). */
export type AppSeen = Record<string, string>;

/** The reply for one function, or one day of a trip. */
export interface AppAnswerLine {
  functionId: string;
  coming: boolean;
  heads: number;
  veg: number;
  arrivalSlot: ArrivalSlot | null;
}

/** Sent to /api/app/events/<slug>/change. Replies and edits say what they started from, so nobody else's change is lost. */
export type AppChange =
  | { do: "reply"; answers: AppAnswerLine[]; seen: AppSeen }
  | { do: "reply-for"; id: string; answers: AppAnswerLine[]; seen: AppSeen }
  | { do: "add"; now: AppFamilyForm }
  | { do: "edit"; id: string; was: AppFamilyForm; now: AppFamilyForm }
  | { do: "delete"; id: string };

/** `event`: as it is now; null when it couldn't be read. `changed`: not saved, as someone else changed it first. */
export type AppChanged = { ok: true; event: AppEvent | null } | { ok: false; error: string; changed?: true; event?: AppEvent | null };
