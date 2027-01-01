// What the Android app (mobile/) gets from /api/app. Types only, shared by the
// server and the app, so a change on one side shows up as an error on the other.
// Installed apps can't be updated from here: add fields, don't rename or remove
// them, or raise MIN_APP so older apps ask for an update.

import type { Expense, Settlement } from "./expenses";
import type { Coming, FriendExpense } from "./friends";
import type { AskDraft, ExpenseDraft, Family, OutPick, SharedBook } from "./sharedExpenses";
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
  costs: { is: "wedding"; expenses: Expense[]; settlements: Settlement[] } | { is: "shared"; book: SharedBook; advances: boolean; edit?: AppCostEdit } | null;
}

/** What the cost forms need besides the book; left out by a website that can't save them yet. */
export interface AppCostEdit {
  /** Families that have replied, for Who's sharing. */
  families: Family[];
  /** Signed-in friends see the costs. */
  friendsSee: boolean;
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
  costs: { book: SharedBook; me: string | null; advances: boolean; /** They can add what they paid. */ canAdd?: boolean } | null;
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
  | { do: "delete"; id: string }
  | AppCostChange;

/** How many they pay for, how many of those eat non-veg, and whether they share. */
export interface AppSharing {
  size: number;
  nonveg: number;
  sharing: boolean;
}
/** A row of Who's sharing that was touched: someone in the book, a family that replied, or a new name. */
export interface AppSharer extends AppSharing {
  id?: string;
  householdId?: string;
  name?: string;
  mobile?: string;
  was: AppSharing | null;
}

/** `again`: an earlier try got no answer, so it may be saved already. What the phone last saw goes along wherever saving over it would lose something. */
export type AppCostChange =
  // The event's owner
  | { do: "cost"; splitting: boolean; cost: ExpenseDraft; again?: boolean }
  | { do: "cost-delete"; id: string; version: number }
  | { do: "sharers"; start: boolean; shareOld: boolean; rows: AppSharer[] }
  | { do: "stop-splitting" }
  | { do: "take-out"; person: string; pick: OutPick; still: string[]; put: number; share: number }
  | { do: "ask"; ask: AskDraft; seen: string }
  | { do: "ask-sent"; person: string }
  | { do: "advance"; person: string; amount: string; paidOn: string; method: string; had: number }
  | { do: "advance-undo"; person: string; had: number }
  | { do: "settling"; on: boolean }
  | { do: "paid"; from: string; to: string; amount: number }
  | { do: "paid-undo"; id: string }
  // A friend, for their own family
  | { do: "my-cost"; cost: FriendExpense; again?: boolean }
  | { do: "my-cost-delete"; id: string; version: number }
  | { do: "i-paid"; to: string; amount: number; kind: "settle" | "advance"; method: "upi" | "cash" }
  | { do: "i-paid-undo"; id: string }
  // Either
  | { do: "arrived"; id: string; yes: boolean }
  | { do: "upi"; upi: string }
  | { do: "bill"; id: string; path: string | null };

/** `event`: as it is now; null when it couldn't be read. `id`: the expense just saved. `changed`: not saved, as someone else changed it first. */
export type AppChanged = { ok: true; id?: string; event: AppEvent | null } | { ok: false; error: string; changed?: true; event?: AppEvent | null };
