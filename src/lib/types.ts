export type Lang = "en" | "mr" | "hi";
export type Side = "bride" | "groom";
export type ResponseSource = "qr" | "link" | "code" | "on_behalf";
/** Who each invitation of a get-together or trip is for: the whole family, or only the person invited. */
export type InviteFor = "family" | "person";
export type ArrivalSlot = "early" | "on_time" | "late";

/** Most people in one reply. */
export const MAX_HEADS = 30;

export interface Bilingual {
  en: string;
  mr: string | null;
}

export interface EventInfo {
  id: string;
  slug: string;
  name: Bilingual;
  /** The language guests can read besides English; null = English only. */
  secondLang: "mr" | "hi" | null;
  cutoffAt: string; // ISO timestamp
  yesShowRate: number;
  pendingShowRate: number;
}

export interface FunctionInfo {
  id: string;
  name: Bilingual;
  startsAt: string; // ISO timestamp
  venue: string | null;
  mapUrl: string | null;
  catered: boolean;
  /** Food is served but vegetarian only: no veg question, everyone counts as veg. */
  vegOnly: boolean;
  /** What happens that day, on a trip: each of its days is one function. */
  plan?: string | null;
}

export interface ResponseRecord {
  functionId: string;
  status: "yes" | "no";
  heads: number;
  veg: number;
  nonveg: number;
  arrivalSlot: ArrivalSlot | null;
  source: ResponseSource;
  updatedAt: string;
}

export interface HouseholdInfo {
  id: string;
  side: Side;
  name: Bilingual;
  softCap: number | null;
  /** The language chosen for them (owner, 14 Nov); Both opens in Marathi. Left out in demo mode. */
  lang?: "both" | "en" | "mr";
}

/** Everything the guest page needs for one household. */
export interface HouseholdView {
  event: EventInfo;
  household: HouseholdInfo;
  functions: FunctionInfo[]; // only the functions this household is invited to
  responses: ResponseRecord[];
  /** Invitation cards to offer: the household's slip language(s) the event has a PDF for (Marathi first). */
  cards?: ("en" | "mr")[];
  /** The number this household's side asks guests to call (Event settings), if set. */
  contactPhone?: string | null;
  /** Set for events other than weddings: their reply page says "host", and may skip the arrival question. */
  party?: { askArrival: boolean; trip: boolean; /** Null: the host hasn’t chosen, and guests are told nothing. */ inviteFor?: InviteFor | null };
  /** How many they had said yes for when the host changed who it is for; gone once they answer again. */
  saidBefore?: number | null;
  /** Get-togethers and trips: they can sign in to see who else is in and the costs (null: they can’t). */
  friends?: { list: boolean; costs: boolean } | null;
}

/** One household x function pair, as the forecast and dashboard see it. */
export interface InviteFact {
  householdId: string;
  side: Side;
  functionId: string;
  status: "yes" | "no" | "pending";
  heads: number;
  veg: number;
  nonveg: number;
  /** The household's cap (most people on the card), or null. */
  cap: number | null;
}

export interface DashboardData {
  event: EventInfo;
  functions: FunctionInfo[];
  facts: InviteFact[];
}

export function pick(text: Bilingual, lang: Lang): string {
  return lang !== "en" && text.mr ? text.mr : text.en;
}
