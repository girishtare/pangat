import "server-only";
import type { InviteModes } from "../invites";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../supabase/config";
import type {
  DashboardData,
  EventInfo,
  FunctionInfo,
  HouseholdView,
  InviteFact,
  ResponseRecord,
  ResponseSource,
  Side,
} from "../types";
import type { Helper, Task } from "../todo";
import type { NormalisedAnswer } from "../validate";
import { hasFriends } from "../friends";
import { replyChanged, type SavedReply } from "../validate";
import { onlyChangedReplies } from "./changed";
import { toSecondCode } from "../languages";

// Guest reads and all writes use the service-role client (bypasses RLS).
// The host dashboard is loaded with the host's own session client instead,
// so row-level security limits it to their event and side.

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error("Supabase is not configured");
  client ??= createClient(cfg.url, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function toEvent(row: any): EventInfo {
  return {
    id: row.id,
    slug: row.slug,
    name: { en: row.name_en, mr: row.name_mr },
    secondLang: toSecondCode(row.second_lang),
    cutoffAt: row.cutoff_at,
    yesShowRate: Number(row.yes_show_rate),
    pendingShowRate: Number(row.pending_show_rate),
  };
}

function toFunction(row: any): FunctionInfo {
  return {
    id: row.id,
    name: { en: row.name_en, mr: row.name_mr },
    startsAt: row.starts_at,
    venue: row.venue,
    mapUrl: row.map_url,
    catered: row.catered,
    vegOnly: !!row.veg_only,
    plan: row.plan ?? null,
  };
}

function toResponse(row: any): ResponseRecord {
  return {
    functionId: row.function_id,
    status: row.status,
    heads: row.heads,
    veg: row.veg,
    nonveg: row.nonveg,
    arrivalSlot: row.arrival_slot,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export const supabaseStore = {
  async getHouseholdByToken(token: string): Promise<HouseholdView | null> {
    const { data, error } = await db()
      .from("households")
      .select("id, side, name_en, name_mr, soft_cap, slip_lang, said_before, events(*), invites(functions(*)), responses(*)")
      .eq("token", token)
      .maybeSingle();
    if (error) throw new Error(`households lookup failed: ${error.message}`);
    if (!data) return null;
    const row = data as any;
    const functions: FunctionInfo[] = (row.invites ?? [])
      .map((i: any) => i.functions)
      .filter(Boolean)
      .sort((a: any, b: any) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime() || a.sort_order - b.sort_order)
      .map(toFunction);
    return {
      event: toEvent(row.events),
      household: {
        id: row.id,
        side: row.side,
        name: { en: row.name_en, mr: row.name_mr },
        // A count typed earlier is kept, but one person is one person.
        softCap: row.events.invite_for === "person" ? 1 : row.soft_cap,
        lang: row.slip_lang === "en" || row.slip_lang === "mr" ? row.slip_lang : "both",
      },
      functions,
      responses: (row.responses ?? []).map(toResponse),
      ...(row.events?.kind && row.events.kind !== "wedding" ? { party: { askArrival: row.events.ask_arrival !== false, trip: row.events.kind === "trip", inviteFor: row.events.invite_for }, saidBefore: row.said_before } : {}),
      friends: hasFriends(row.events?.kind ?? "") && row.events.guest_sign_in && (row.events.guest_list || row.events.guest_costs) ? { list: row.events.guest_list, costs: row.events.guest_costs } : null,
      contactPhone: (row.side === "groom" ? row.events?.contact_phone_groom : row.events?.contact_phone_bride) ?? null,
      cards: (["mr", "en"] as const).filter(
        (l) => (row.slip_lang === "both" || row.slip_lang === l) && !!row.events?.[`card_${row.side}_${l}_path`],
      ),
    };
  },

  async saveResponses(householdId: string, answers: NormalisedAnswer[], source: ResponseSource): Promise<void> {
    const updated_at = new Date().toISOString();
    const rows = answers.map((a) => ({
      household_id: householdId,
      function_id: a.functionId,
      status: a.status,
      heads: a.heads,
      veg: a.veg,
      nonveg: a.nonveg,
      arrival_slot: a.arrivalSlot,
      source,
      updated_at,
    }));
    const changed = await onlyChangedReplies(db(), householdId, rows);
    if (changed.length === 0) return; // sent again with nothing changed
    const { error } = await db().from("responses").upsert(changed, { onConflict: "household_id,function_id" });
    if (error) throw new Error(`saving responses failed: ${error.message}`);
  },

  getDashboard(eventSlug: string): Promise<DashboardData | null> {
    return loadDashboard(db(), eventSlug);
  },
};

/** They have answered since the host changed who the invitation is for. */
export async function settleChange(householdId: string): Promise<void> {
  const { error } = await db().from("households").update({ said_before: null }).eq("id", householdId);
  // The reply itself is saved: at worst they are told about the change once more.
  if (error) console.error("change not settled", error.message);
}

/** When each of a household's replies was last saved, as the person changing it saw them (function id → updated_at). */
export type Seen = Record<string, string>;

/**
 * Saves a reply only if it is still the one `seen`: false when someone changed
 * it meanwhile. Each row is written only while it is untouched, so two people
 * saving at the same moment can't both win. Saving what is already there is
 * fine, so an app that lost the answer can send it again.
 */
export async function saveRepliesIfSame(householdId: string, answers: NormalisedAnswer[], seen: Seen, by: { source: ResponseSource; updated_by?: string }): Promise<boolean> {
  const { data, error } = await db().from("responses").select("function_id, status, heads, veg, nonveg, arrival_slot, updated_at").eq("household_id", householdId);
  if (error) throw new Error(`responses lookup failed: ${error.message}`);
  const saved = new Map((data ?? []).map((r) => [r.function_id as string, r as SavedReply & { updated_at: string }]));
  const updated_at = new Date().toISOString();
  const changed = answers
    .map((a) => ({ household_id: householdId, function_id: a.functionId, status: a.status, heads: a.heads, veg: a.veg, nonveg: a.nonveg, arrival_slot: a.arrivalSlot, ...by, updated_at }))
    .filter((r) => replyChanged(saved.get(r.function_id), r));
  if (!changed.length) return true;
  if (Object.keys(seen).length !== saved.size || [...saved].some(([id, r]) => seen[id] !== r.updated_at)) return false;
  for (const row of changed) {
    const was = saved.get(row.function_id);
    if (!was) {
      const { error: e } = await db().from("responses").insert(row);
      if (e?.code === "23505") return false;
      if (e) throw new Error(`saving reply failed: ${e.message}`);
      continue;
    }
    const { data: done, error: e } = await db().from("responses").update(row).eq("household_id", householdId).eq("function_id", row.function_id).eq("updated_at", was.updated_at).select("function_id");
    if (e) throw new Error(`saving reply failed: ${e.message}`);
    if (!done.length) return false;
  }
  return true;
}

/** Dashboard data as `client` is allowed to see it (all of it for service role; one side for a host). */
export async function loadDashboard(client: SupabaseClient, eventSlug: string): Promise<DashboardData | null> {
  const { data: ev, error: evErr } = await client.from("events").select("*").eq("slug", eventSlug).maybeSingle();
  if (evErr) throw new Error(`event lookup failed: ${evErr.message}`);
  if (!ev) return null;

  const [fnRes, hhRes] = await Promise.all([
    client.from("functions").select("*").eq("event_id", ev.id).order("starts_at").order("sort_order"),
    client
      .from("households")
      .select("id, side, soft_cap, invites(function_id), responses(function_id, status, heads, veg, nonveg)")
      .eq("event_id", ev.id)
      .range(0, 4999),
  ]);
  if (fnRes.error) throw new Error(`functions lookup failed: ${fnRes.error.message}`);
  if (hhRes.error) throw new Error(`households lookup failed: ${hhRes.error.message}`);

  // Veg-only functions count every "yes" person as veg, whatever an older reply said.
  const vegOnly = new Set(((fnRes.data ?? []) as any[]).filter((f) => f.catered && f.veg_only).map((f) => f.id as string));
  const facts: InviteFact[] = [];
  for (const h of (hhRes.data ?? []) as any[]) {
    for (const inv of h.invites ?? []) {
      const r = (h.responses ?? []).find((x: any) => x.function_id === inv.function_id);
      facts.push({
        householdId: h.id,
        side: h.side,
        functionId: inv.function_id,
        status: r ? r.status : "pending",
        heads: r?.heads ?? 0,
        veg: vegOnly.has(inv.function_id) && r?.status === "yes" ? r.heads : (r?.veg ?? 0),
        nonveg: vegOnly.has(inv.function_id) ? 0 : (r?.nonveg ?? 0),
        cap: ev.invite_for === "person" ? 1 : (h.soft_cap ?? null),
      });
    }
  }
  return { event: toEvent(ev), functions: (fnRes.data ?? []).map(toFunction), facts };
}

export type HostAccess = { side: Side | null; role: "owner" | "co_owner" } | null;

/** The signed-in host's role for this event, or null if they are not a host of it. */
export async function loadHostAccess(client: SupabaseClient, eventSlug: string): Promise<HostAccess> {
  const { data, error } = await client.from("hosts").select("side, role, events!inner(slug)").eq("events.slug", eventSlug).maybeSingle();
  if (error) throw new Error(`host lookup failed: ${error.message}`);
  return data ? { side: (data as any).side ?? null, role: (data as any).role === "owner" ? "owner" : "co_owner" } : null;
}

/* ---------- Guest list (stage 2.2) ---------- */

export interface HouseholdKey {
  id: string;
  side: Side;
  nameEn: string;
  mobile: string | null;
  location: string | null;
  emails: string[];
  shortCode: string;
}

/**
 * Every household of the event, both sides, for duplicate checks and short-code
 * uniqueness. Service role: a one-side host must not miss a clash with the
 * other side. Callers show only "also on the other side", never the details.
 */
export async function loadHouseholdKeys(eventId: string): Promise<HouseholdKey[]> {
  const { data, error } = await db()
    .from("households")
    .select("id, side, name_en, mobile, location, emails, short_code")
    .eq("event_id", eventId)
    .range(0, 9999);
  if (error) throw new Error(`household keys lookup failed: ${error.message}`);
  return (data ?? []).map((r: any) => ({ id: r.id, side: r.side, nameEn: r.name_en, mobile: r.mobile, location: r.location ?? null, emails: r.emails, shortCode: r.short_code }));
}

export interface NewHousehold {
  side: Side | null;
  groupId?: string | null;
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  softCap: number | null;
  location: string | null;
  notes: string | null;
  functionIds: string[];
  token: string;
  shortCode: string;
  slipLang?: "both" | "en" | "mr";
  inviteBy?: { card: boolean; wa: boolean };
  emails?: string[];
}

/** Rows as import_households takes them. */
export const householdRows = (rows: NewHousehold[]) =>
  rows.map((r) => ({
    side: r.side,
    group_id: r.groupId ?? null,
    name_en: r.nameEn,
    name_mr: r.nameMr,
    mobile: r.mobile,
    token: r.token,
    short_code: r.shortCode,
    soft_cap: r.softCap,
    location: r.location,
    notes: r.notes,
    slip_lang: r.slipLang ?? "both",
    invite_by_card: r.inviteBy ? r.inviteBy.card : null,
    invite_by_wa: r.inviteBy ? r.inviteBy.wa : null,
    emails: r.emails ?? [],
    function_ids: r.functionIds,
  }));

/** Inserts households and their invites in one transaction (see migration 0004). */
export async function insertHouseholds(eventId: string, rows: NewHousehold[]): Promise<number> {
  const { data, error } = await db().rpc("import_households", { p_event: eventId, p_households: householdRows(rows) });
  if (error) throw new Error(`import failed: ${error.message}`);
  return Number(data);
}

export interface GuestRow {
  id: string;
  side: Side;
  /** Their group on events without sides (null: none). */
  groupId?: string | null;
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  shortCode: string;
  token: string;
  /** The short key for /i/ links (migration 0032). */
  linkCode?: string | null;
  softCap: number | null;
  location: string | null;
  notes: string | null;
  emails: string[];
  createdAt: string;
  functionIds: string[];
  replied: string[]; // function ids with a reply
  /** The most people in any one of their replies (0 when none): compared with the cap. */
  maxHeads: number;
  /** Their whole reply; only when asked for. */
  responses?: ResponseRecord[];
  /** The language its slip is printed in. */
  slipLang: SlipLang;
  /** How they are to be invited, and what has gone out (migration 0025). */
  invite: InviteModes;
  /** On the print list (Slips → Print list; migration 0023). */
  printRequested: boolean;
}

export type SlipLang = "both" | "en" | "mr";
export type { InviteModes } from "../invites";

/** Households as the signed-in host may see them (RLS: their side only). */
export async function listGuests(client: SupabaseClient, eventId: string, replies = false): Promise<GuestRow[]> {
  const { data, error } = await client
    .from("households")
    .select(`id, side, group_id, name_en, name_mr, mobile, short_code, token, link_code, soft_cap, location, notes, emails, created_at, slip_lang, invite_by_card, invite_by_wa, card_sent_at, wa_sent_at, print_requested_at, invites(function_id), responses(${replies ? "*" : "function_id, heads"})`)
    .eq("event_id", eventId)
    .order("side")
    .order("created_at")
    .range(0, 9999);
  if (error) throw new Error(`guest list lookup failed: ${error.message}`);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    side: r.side,
    groupId: r.group_id ?? null,
    nameEn: r.name_en,
    nameMr: r.name_mr,
    mobile: r.mobile,
    shortCode: r.short_code,
    token: r.token,
    linkCode: r.link_code ?? null,
    softCap: r.soft_cap,
    location: r.location ?? null,
    notes: r.notes ?? null,
    emails: r.emails ?? [],
    createdAt: r.created_at,
    functionIds: (r.invites ?? []).map((i: any) => i.function_id),
    replied: (r.responses ?? []).map((x: any) => x.function_id),
    maxHeads: Math.max(0, ...(r.responses ?? []).map((x: any) => Number(x.heads) || 0)),
    ...(replies && { responses: (r.responses ?? []).map(toResponse) }),
    slipLang: r.slip_lang === "en" || r.slip_lang === "mr" ? r.slip_lang : "both",
    invite: { card: r.invite_by_card !== false, wa: !!r.invite_by_wa, cardSent: !!r.card_sent_at, waSent: !!r.wa_sent_at },
    printRequested: !!r.print_requested_at,
  }));
}

/* ---------- To-do list (read as the host: row-level security keeps co-owners to their side) ---------- */

export async function listHelpers(client: SupabaseClient, eventId: string): Promise<Helper[]> {
  const { data, error } = await client
    .from("helpers")
    .select("id, full_name, phone, side, host_user_id")
    .eq("event_id", eventId)
    .order("full_name")
    .range(0, 999);
  if (error) throw new Error(`helper lookup failed: ${error.message}`);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, fullName: r.full_name, phone: r.phone, side: r.side, hostUserId: r.host_user_id }));
}

export async function listTasks(client: SupabaseClient, eventId: string): Promise<Task[]> {
  const { data, error } = await client
    .from("tasks")
    .select("id, helper_id, side, title, note, function_id, due_on, status, updated_at")
    .eq("event_id", eventId)
    .order("due_on")
    .range(0, 1999);
  if (error) throw new Error(`task lookup failed: ${error.message}`);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    helperId: r.helper_id,
    side: r.side,
    title: r.title,
    note: r.note,
    functionId: r.function_id,
    dueOn: r.due_on,
    status: r.status,
    updatedAt: r.updated_at,
  }));
}
