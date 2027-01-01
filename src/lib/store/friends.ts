import "server-only";
import { hasFriends, type Coming, type FriendAccess, whenLine } from "../friends";
import type { InviteFor } from "../types";
import { admin } from "./admin";
import { loadOwnerName } from "./sharedExpenses";
import { todayIst } from "../todo";

// Friends' sign-in (migration 0042). Friends have no database access of their
// own, so everything here uses the service role: callers check who is asking
// first, and nothing here hands a phone number or an email to a friend.

export interface FriendFunction {
  id: string;
  name: string;
  startsAt: string;
  venue: string | null;
  mapUrl: string | null;
  plan: string | null;
  asksVeg: boolean;
}

export interface FriendEvent {
  id: string;
  slug: string;
  name: string;
  kind: string;
  access: FriendAccess;
  ownerId: string;
  hostName: string;
  /** Who each invitation is for; null: the host hasn’t said. Only ever told to the guest it is about. */
  inviteFor: InviteFor | null;
  /** The number guests may call, already on their reply page. */
  contactPhone: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const EVENT = "id, slug, name_en, kind, guest_sign_in, guest_list, guest_costs, guest_add, invite_for, contact_phone_bride, hosts(user_id, role)";

export async function toEvent(e: any): Promise<FriendEvent> {
  const ownerId = (e.hosts as any[]).find((h) => h.role === "owner")?.user_id ?? "";
  const name = ownerId ? await loadOwnerName(e.id, ownerId) : "You";
  return {
    id: e.id,
    slug: e.slug,
    name: e.name_en,
    kind: e.kind,
    access: { signIn: hasFriends(e.kind) && e.guest_sign_in, list: e.guest_list, costs: e.guest_costs, add: e.guest_costs && e.guest_add },
    ownerId,
    hostName: name === "You" ? "The host" : name,
    inviteFor: e.invite_for,
    contactPhone: e.contact_phone_bride,
  };
}

/* ---------- Signing in ---------- */

/**
 * Someone invited as a co-owner, or who signed up with a password, and hasn't
 * confirmed their email gets Supabase's "Confirm sign up" email, which shows a
 * code only to a login marked as a friend's (supabase/templates/confirm.html).
 * Marks it, or they'd get a link while we ask for a code. Supabase doesn't
 * save the mark itself for a login that exists. Never stops the code going.
 */
export async function wantsCode(email: string): Promise<void> {
  try {
    const db = admin();
    const { data: id, error } = await db.rpc("user_id_by_email", { p_email: email });
    if (error) throw error;
    if (!id) return;
    const { data, error: readError } = await db.auth.admin.getUserById(id as string);
    if (readError) throw readError;
    if (data.user.email_confirmed_at || data.user.user_metadata?.friend) return;
    const { error: markError } = await db.auth.admin.updateUserById(id as string, { user_metadata: { friend: true } });
    if (markError) throw markError;
  } catch (err) {
    console.error("code email not prepared", err);
  }
}

/* ---------- Joining ---------- */

export interface JoinTarget {
  householdId: string;
  householdName: string;
  token: string;
  event: FriendEvent;
  /** First names of who is already in for this family. */
  joined: string[];
}

/** The family a personal link belongs to; null for an unknown link. */
export async function joinTarget(token: string): Promise<JoinTarget | null> {
  const { data, error } = await admin().from("households").select(`id, name_en, token, events(${EVENT}), guest_members(name, status)`).eq("token", token).maybeSingle();
  if (error) throw new Error(`link lookup failed: ${error.message}`);
  if (!data) return null;
  const h = data as any;
  return {
    householdId: h.id,
    householdName: h.name_en,
    token: h.token,
    event: await toEvent(h.events),
    joined: (h.guest_members as any[]).filter((m) => m.status === "in").map((m) => m.name),
  };
}

export interface Membership {
  id: string;
  status: "in" | "asking" | "out";
  householdId: string;
  householdName: string;
  name: string;
}

export async function membershipOf(eventId: string, userId: string): Promise<Membership | null> {
  const { data, error } = await admin().from("guest_members").select("id, status, name, household_id, households(name_en)").eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`membership lookup failed: ${error.message}`);
  const m = data as any;
  return m && { id: m.id, status: m.status, name: m.name, householdId: m.household_id, householdName: m.households.name_en };
}

export async function joinFamily(eventId: string, householdId: string, userId: string, name: string, email: string): Promise<"in" | "asking" | "other" | "full"> {
  const { data, error } = await admin().rpc("join_guest", { p_event: eventId, p_household: householdId, p_user: userId, p_name: name, p_email: email });
  if (error) throw new Error(`joining failed: ${error.message}`);
  return data;
}

const CODES_AN_HOUR = 6;

/** Counts a code against the family's link; false when it has sent enough for now. */
export async function countCode(householdId: string): Promise<boolean> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await admin().from("guest_code_sends").select("id", { count: "exact", head: true }).eq("household_id", householdId).gte("sent_at", since);
  if (error) throw new Error(`code count failed: ${error.message}`);
  if ((count ?? 0) >= CODES_AN_HOUR) return false;
  const { error: e } = await admin().from("guest_code_sends").insert({ household_id: householdId });
  if (e) throw new Error(`code count failed: ${e.message}`);
  return true;
}

/* ---------- Who has signed in ---------- */

export interface Member {
  id: string;
  userId: string;
  householdId: string;
  householdName: string;
  name: string;
  /** For the host only. */
  email: string;
  status: "in" | "asking";
}

/** Everyone in or asking, for one family or (the host) the whole event. */
export async function listMembers(eventId: string, householdId?: string): Promise<Member[]> {
  let q = admin().from("guest_members").select("id, user_id, household_id, name, email, status, households(name_en)").eq("event_id", eventId).in("status", ["in", "asking"]);
  if (householdId) q = q.eq("household_id", householdId);
  const { data, error } = await q.order("created_at");
  if (error) throw new Error(`members lookup failed: ${error.message}`);
  return (data as any[]).map((m) => ({ id: m.id, userId: m.user_id, householdId: m.household_id, householdName: m.households.name_en, name: m.name, email: m.email, status: m.status }));
}

export async function letIn(eventId: string, memberId: string): Promise<"in" | "full" | null> {
  const { data, error } = await admin().rpc("let_guest_in", { p_event: eventId, p_member: memberId });
  if (error) throw new Error(`letting in failed: ${error.message}`);
  return data;
}

/** Turned down (they were asking) or removed (they were in). What their family replied and paid stays. False: already done. */
export async function putOut(eventId: string, memberId: string, from: "in" | "asking"): Promise<boolean> {
  const { data, error } = await admin().from("guest_members").update({ status: "out" }).eq("event_id", eventId).eq("id", memberId).eq("status", from).select("id");
  if (error) throw new Error(`removing failed: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function saveAccess(eventId: string, a: FriendAccess): Promise<void> {
  const { error } = await admin().from("events").update({ guest_sign_in: a.signIn, guest_list: a.list, guest_costs: a.costs, guest_add: a.add }).eq("id", eventId);
  if (error) throw new Error(`saving what guests see failed: ${error.message}`);
}

/** Read apart from hostGate, which every host page uses. */
export async function loadAccess(eventId: string): Promise<FriendAccess> {
  const { data, error } = await admin().from("events").select("guest_sign_in, guest_list, guest_costs, guest_add").eq("id", eventId).single();
  if (error) throw new Error(`what guests see: lookup failed: ${error.message}`);
  return { signIn: data.guest_sign_in, list: data.guest_list, costs: data.guest_costs, add: data.guest_add };
}

/* ---------- A friend's own events ---------- */

export interface FriendContext {
  memberId: string;
  name: string;
  household: { id: string; name: string; token: string };
  event: FriendEvent;
  /** Only what their family is invited to, in date order. */
  functions: FriendFunction[];
  reply: { functionId: string; heads: number; nonveg: number }[];
}

const CONTEXT = `id, name, households(id, name_en, token, invites(functions(id, name_en, starts_at, sort_order, venue, map_url, plan, catered, veg_only)), responses(function_id, status, heads, nonveg)), events!inner(${EVENT})`;

async function toContext(m: any): Promise<FriendContext> {
  const h = m.households;
  const functions = (h.invites as any[])
    .map((i) => i.functions)
    .filter(Boolean)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((f): FriendFunction => ({ id: f.id, name: f.name_en, startsAt: f.starts_at, venue: f.venue, mapUrl: f.map_url, plan: f.plan, asksVeg: f.catered && !f.veg_only }));
  return {
    memberId: m.id,
    name: m.name,
    household: { id: h.id, name: h.name_en, token: h.token },
    event: await toEvent(m.events),
    functions,
    reply: (h.responses as any[]).map((r) => ({ functionId: r.function_id, heads: r.status === "yes" ? r.heads : 0, nonveg: r.status === "yes" ? r.nonveg : 0 })),
  };
}

/**
 * Null: not in for this event, or the host has switched signing in off.
 * `signal` makes it a fresh read: within one page load an identical request is
 * otherwise answered from the first one, which misses someone let in since.
 */
export async function friendContext(slug: string, userId: string, signal?: AbortSignal): Promise<FriendContext | null> {
  const query = admin().from("guest_members").select(CONTEXT).eq("user_id", userId).eq("status", "in").eq("events.slug", slug);
  const { data, error } = await (signal ? query.abortSignal(signal) : query).maybeSingle();
  if (error) throw new Error(`event lookup failed: ${error.message}`);
  if (!data) return null;
  const c = await toContext(data);
  return c.event.access.signIn ? c : null;
}

/** Every event someone is in as a guest. */
export async function friendEvents(userId: string): Promise<FriendContext[]> {
  const { data, error } = await admin().from("guest_members").select(CONTEXT).eq("user_id", userId).eq("status", "in");
  if (error) throw new Error(`events lookup failed: ${error.message}`);
  return (await Promise.all((data ?? []).map(toContext))).filter((c) => c.event.access.signIn);
}

/** Families invited to anything this one is, with their replies to just those. By name, theirs marked by id. */
export async function whoIsComing(c: FriendContext): Promise<Coming[]> {
  const ids = c.functions.map((f) => f.id);
  if (!ids.length) return [];
  const { data, error } = await admin()
    .from("households")
    .select("id, name_en, invites!inner(function_id), responses(function_id, status, heads)")
    .eq("event_id", c.event.id)
    .in("invites.function_id", ids)
    .order("name_en")
    .range(0, 1999);
  if (error) throw new Error(`guest list lookup failed: ${error.message}`);
  const trip = c.event.kind === "trip";
  return (data as any[]).map((h) => {
    const mine = (h.responses as any[]).filter((r) => ids.includes(r.function_id));
    const parts = c.functions
      .filter((f) => h.invites.some((i: any) => i.function_id === f.id))
      .map((f) => {
        const r = mine.find((x) => x.function_id === f.id);
        return { name: trip ? weekday(f.startsAt, c.functions.length) : f.name, heads: r?.status === "yes" ? (r.heads as number) : 0 };
      });
    return { id: h.id, name: h.name_en, heads: mine.length ? Math.max(0, ...parts.map((p) => p.heads)) : null, when: whenLine(parts, trip) };
  });
}

/** People per function, by function id. */
export async function headsPerFunction(c: FriendContext): Promise<Record<string, number>> {
  const { data, error } = await admin().from("responses").select("function_id, heads").eq("status", "yes").in("function_id", c.functions.map((f) => f.id)).range(0, 9999);
  if (error) throw new Error(`headcount lookup failed: ${error.message}`);
  const out: Record<string, number> = Object.fromEntries(c.functions.map((f) => [f.id, 0]));
  for (const r of data ?? []) out[r.function_id] += r.heads;
  return out;
}

/** The date of the event's last function (all of them, also ones this family isn't invited to). */
export async function lastDay(eventId: string): Promise<string | null> {
  const { data, error } = await admin().from("functions").select("starts_at").eq("event_id", eventId).order("starts_at", { ascending: false }).limit(1);
  if (error) throw new Error(`event lookup failed: ${error.message}`);
  return data?.[0] ? todayIst(Date.parse(data[0].starts_at)) : null;
}

/** "Saturday"; on a trip longer than a week, "Sat 20 Feb", as a weekday could be either of two. */
function weekday(iso: string, days: number): string {
  return new Intl.DateTimeFormat("en-GB", days > 7 ? { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" } : { weekday: "long", timeZone: "Asia/Kolkata" }).format(new Date(iso)).replace(",", "");
}
