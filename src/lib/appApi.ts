// What the Android app (mobile/) gets from /api/app. Types only, shared by the
// server and the app, so a change on one side shows up as an error on the other.
// Installed apps can't be updated from here: add fields, don't rename or remove
// them, or raise MIN_APP so older apps ask for an update.

import type { Expense, Settlement } from "./expenses";
import type { Coming, FriendAccess, FriendExpense } from "./friends";
import type { Food } from "./newEvent";
import type { AskDraft, ExpenseDraft, Family, OutPick, SharedBook } from "./sharedExpenses";
import type { ArrivalSlot, HouseholdView, InviteFact, InviteFor, ResponseRecord, Side } from "./types";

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
  /** Who each invitation is for; absent or null: the host hasn’t said (whole family). Since 0.9. */
  inviteFor?: InviteFor | null;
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
  /** The owner's only, and not for weddings yet: what Event settings holds. */
  settings?: AppSettings;
  /** The owner's only; null for co-owners. */
  costs: { is: "wedding"; expenses: Expense[]; settlements: Settlement[] } | { is: "shared"; book: SharedBook; advances: boolean; edit?: AppCostEdit } | null;
}

/* ---------- Event settings ---------- */

/** As its form holds it: text as typed, "" for nothing. */
export interface AppEventForm {
  name: string;
  /** In the event's second language. */
  nameMr: string;
  /** The day replies close (YYYY-MM-DD); the time of day stays as it was. */
  closes: string;
  /** Who guests can call. */
  contact: string;
  askArrival: boolean;
  /** Of those who say yes, and of those who never reply, how many come (per cent). */
  yes: string;
  pending: string;
}

export interface AppFunctionForm {
  name: string;
  nameMr: string;
  /** YYYY-MM-DD and HH:MM, India time. */
  date: string;
  time: string;
  venue: string;
  map: string;
  food: Food;
}

/** A trip's days, and what is the same on all of them. */
export interface AppTripForm {
  first: string;
  last: string;
  venue: string;
  map: string;
  food: Food;
  /** Day (YYYY-MM-DD) → what happens; only days with something. */
  plans: Record<string, string>;
}

export interface AppHost {
  id: string;
  name: string;
  email: string;
  mobile: string;
  owner: boolean;
  you: boolean;
  /** False until they have accepted the invitation. */
  joined: boolean;
  lastSignIn: string | null;
}

export interface AppSettings {
  event: AppEventForm;
  /** Empty for a trip, which has days instead. */
  functions: { id: string; form: AppFunctionForm }[];
  trip: AppTripForm | null;
  hosts: AppHost[];
  maxCoOwners: number;
  /** Only where guests can sign in. */
  friends: { access: FriendAccess; members: { id: string; name: string; email: string; familyId: string; asking: boolean }[] } | null;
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
  /** As on their reply page. Since 0.9. */
  inviteFor?: InviteFor | null;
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
  | AppEventChange
  | AppCostChange;

/** Only what the form shows; `was` is what it started from. */
export interface AppEdit<T> {
  was: Partial<T>;
  now: Partial<T>;
}

/** The event itself: its owner only. */
export type AppEventChange =
  | { do: "event"; event?: AppEdit<AppEventForm>; fn?: AppEdit<AppFunctionForm> & { id: string }; trip?: AppEdit<AppTripForm> }
  | { do: "fn-add"; now: AppFunctionForm; inviteAll: boolean }
  | { do: "fn-delete"; id: string }
  | { do: "host-add"; name: string; email: string; mobile: string; again?: boolean }
  | { do: "host-edit"; id: string; was: { name: string; mobile: string }; now: { name: string; mobile: string } }
  | { do: "host-remove"; id: string }
  | { do: "host-resend"; id: string }
  | { do: "access"; key: keyof FriendAccess; on: boolean }
  | { do: "join"; id: string; yes: boolean }
  | { do: "friend-remove"; id: string }
  | { do: "clear-reply"; id: string; seen: AppSeen }
  | { do: "delete-event" };

/** Sent to /api/app/events to make one; not a wedding yet. */
export interface AppNewEvent {
  kind: string;
  secondLang: string;
  answers: Record<string, string>;
  nameEn: string;
  nameMr: string;
  date: string;
  last: string;
  cutoff: string;
  functions: { en: string; mr: string; date: string; time: string; food: string }[];
  food: string;
  plans: Record<string, string>;
  groups: string[];
  askArrival: boolean;
  /** Who each invitation is for, on get-togethers and trips; apps before 0.9 don’t ask. */
  inviteFor?: string;
  /** Four letters or digits, the same on every try, so that a try whose answer got lost isn't made twice. */
  mark: string;
}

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

/** `event`: as it is now; null when it couldn't be read. `id`: the expense just saved. `message`: what happened, in words; `link`: a WhatsApp message to send. `changed`: not saved, as someone else changed it first. */
export type AppChanged = { ok: true; id?: string; message?: string; link?: string; event: AppEvent | null } | { ok: false; error: string; changed?: true; event?: AppEvent | null };
