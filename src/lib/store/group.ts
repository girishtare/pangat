import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { FRIEND_KINDS, googleName, hasFriends, letInEmail } from "../friends";
import { groupNotice, guessFamily, type GuessFamily } from "../group";
import type { DetailChange } from "../guestDetails";
import { sendCardMail } from "../mail";
import { publicBaseUrl } from "../site";
import { todayIst } from "../todo";
import { admin } from "./admin";
import { EVENT, listMembers, toEvent, type FriendEvent, type Member } from "./friends";
import { householdRows, type NewHousehold } from "./supabase";

// One link for a group (migration 0043). Like friends.ts, everything here uses
// the service role: callers check who is asking first.

/* eslint-disable @typescript-eslint/no-explicit-any */

/* ---------- From the link ---------- */

export interface GroupTarget {
  event: FriendEvent;
  /** False: closed, over, or signing in is off. */
  works: boolean;
  starts: string[];
  /** Guests can still reply. */
  canReply: boolean;
}

const over = (starts: string[]) => starts.length > 0 && todayIst(Math.max(...starts.map((s) => Date.parse(s)))) < todayIst();

/** The event a group link opens; null for an unknown (or replaced) code. */
export async function groupTarget(code: string): Promise<GroupTarget | null> {
  const { data, error } = await admin().from("events").select(`${EVENT}, group_open, cutoff_at, functions(starts_at)`).eq("group_code", code).maybeSingle();
  if (error) throw new Error(`group link lookup failed: ${error.message}`);
  if (!data) return null;
  const e = data as any;
  const event = await toEvent(e);
  const starts = (e.functions as { starts_at: string }[]).map((f) => f.starts_at);
  return { event, starts, works: e.group_open && event.access.signIn && !over(starts), canReply: Date.now() <= Date.parse(e.cutoff_at) };
}

/** In, when they are already or their email is saved for one family with room. */
export async function joinByEmail(eventId: string, userId: string, name: string | null, email: string): Promise<boolean> {
  const { data, error } = await admin().rpc("join_by_email", { p_event: eventId, p_user: userId, p_name: name, p_email: email });
  if (error) throw new Error(`joining by email failed: ${error.message}`);
  return data === true;
}

/** The get-togethers and trips an email is saved for, with who runs each and who is in for that family. */
async function savedFor(email: string): Promise<{ eventId: string; hosts: string[]; members: string[] }[]> {
  const { data, error } = await admin()
    .from("households")
    .select("event_id, events!inner(kind, guest_sign_in, hosts(user_id)), guest_members(user_id, status)")
    .contains("emails", [email.toLowerCase()])
    .in("events.kind", FRIEND_KINDS)
    .eq("events.guest_sign_in", true);
  if (error) throw new Error(`saved email lookup failed: ${error.message}`);
  return (data as any[]).map((h) => ({
    eventId: h.event_id,
    hosts: h.events.hosts.map((x: any) => x.user_id),
    members: h.guest_members.filter((m: any) => m.status === "in").map((m: any) => m.user_id),
  }));
}

/** Some host has saved this email for a guest, so it may have a login. */
export const isSavedEmail = async (email: string) => (await savedFor(email)).length > 0;

/**
 * Lets someone in to every event their email is saved for, however they signed
 * in (owner, 31 Dec): the same matching as the group link, and it works with
 * that link closed. Only an email they have proved is theirs counts. True when
 * it let them in to something. Never throws: the page it runs on still opens.
 */
export async function joinSavedEvents(userId: string, email: string): Promise<boolean> {
  try {
    if (!email.includes("@")) return false;
    const fresh = (await savedFor(email)).filter((h) => !h.hosts.includes(userId) && !h.members.includes(userId));
    if (!fresh.length) return false;
    const { data, error } = await admin().auth.admin.getUserById(userId);
    if (error) throw error;
    const user = data.user;
    if (!user.email_confirmed_at || user.email?.toLowerCase() !== email.toLowerCase()) return false;
    const events = [...new Set(fresh.map((h) => h.eventId))];
    const joined = await Promise.all(events.map((id) => joinByEmail(id, userId, googleName(user.user_metadata), email)));
    return joined.includes(true);
  } catch (err) {
    console.error("matching a saved email failed", err);
    return false;
  }
}

export interface Waiting {
  name: string;
  status: "waiting" | "no";
  /** Null: no reply yet; 0: can't come. */
  heads: number | null;
}

export async function waitingAs(eventId: string, userId: string): Promise<Waiting | null> {
  const { data, error } = await admin().from("group_requests").select("name, status, heads").eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`waiting lookup failed: ${error.message}`);
  return data as Waiting | null;
}

/** Asks the host who they are. Asking again changes nothing, also after a no. */
export async function askHost(eventId: string, userId: string, name: string, email: string): Promise<void> {
  const { error } = await admin()
    .from("group_requests")
    .upsert({ event_id: eventId, user_id: userId, name, email: email.toLowerCase() }, { onConflict: "event_id,user_id", ignoreDuplicates: true });
  if (error) throw new Error(`asking the host failed: ${error.message}`);
}

/** Their reply until the host lets them in. False: they aren't waiting any more. */
export async function holdReply(eventId: string, userId: string, heads: number): Promise<boolean> {
  const { data, error } = await admin().from("group_requests").update({ heads }).eq("event_id", eventId).eq("user_id", userId).eq("status", "waiting").select("id");
  if (error) throw new Error(`keeping the reply failed: ${error.message}`);
  return (data ?? []).length > 0;
}

const CODES_AN_HOUR = 60;

/** Counts a code against the event's group link; false when it has sent enough for now. */
export async function countGroupCode(eventId: string): Promise<boolean> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await admin().from("guest_code_sends").select("id", { count: "exact", head: true }).eq("event_id", eventId).gte("sent_at", since);
  if (error) throw new Error(`code count failed: ${error.message}`);
  if ((count ?? 0) >= CODES_AN_HOUR) return false;
  const { error: e } = await admin().from("guest_code_sends").insert({ event_id: eventId });
  if (e) throw new Error(`code count failed: ${e.message}`);
  return true;
}

/* ---------- The owner's side ---------- */

export async function loadGroupLink(eventId: string): Promise<{ code: string; open: boolean; signIn: boolean; over: boolean }> {
  const { data, error } = await admin().from("events").select("group_code, group_open, guest_sign_in, functions(starts_at)").eq("id", eventId).single();
  if (error) throw new Error(`group link lookup failed: ${error.message}`);
  return { code: data.group_code, open: data.group_open, signIn: data.guest_sign_in, over: over((data.functions as { starts_at: string }[]).map((f) => f.starts_at)) };
}

/** A new code: the old link stops working at once. Also opens a closed link. */
/** Makes a new link; the old one stops working. Returns the new code. */
export async function replaceGroupLink(eventId: string): Promise<string> {
  let code = "";
  while (code.length < 10) code += randomBytes(15).toString("base64").replace(/[^A-Za-z0-9]/g, "");
  code = code.slice(0, 10);
  const { error } = await admin().from("events").update({ group_code: code, group_open: true }).eq("id", eventId);
  if (error) throw new Error(`replacing the group link failed: ${error.message}`);
  return code;
}

export async function closeGroupLink(eventId: string): Promise<void> {
  const { error } = await admin().from("events").update({ group_open: false }).eq("id", eventId);
  if (error) throw new Error(`closing the group link failed: ${error.message}`);
}

export interface GroupRequest {
  id: string;
  userId: string;
  name: string;
  email: string;
  heads: number | null;
}

export async function listWaiting(eventId: string): Promise<GroupRequest[]> {
  const { data, error } = await admin().from("group_requests").select("id, user_id, name, email, heads").eq("event_id", eventId).eq("status", "waiting").order("created_at");
  if (error) throw new Error(`waiting list lookup failed: ${error.message}`);
  return (data ?? []).map((r) => ({ id: r.id, userId: r.user_id, name: r.name, email: r.email, heads: r.heads }));
}

export async function countWaiting(eventId: string): Promise<number> {
  const { count, error } = await admin().from("group_requests").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("status", "waiting");
  if (error) throw new Error(`waiting count failed: ${error.message}`);
  return count ?? 0;
}

/** To a family on the list, or a new one. 'full': two people are in; null: no longer waiting. */
export async function confirmWaiting(eventId: string, requestId: string, to: { householdId: string } | { row: NewHousehold }): Promise<"in" | "full" | null> {
  const { data, error } = await admin().rpc("confirm_group_request", {
    p_event: eventId,
    p_request: requestId,
    p_household: "householdId" in to ? to.householdId : null,
    p_new: "row" in to ? householdRows([to.row]) : null,
  });
  if (error) throw new Error(`letting in failed: ${error.message}`);
  return data;
}

export async function turnDown(eventId: string, requestId: string): Promise<boolean> {
  const { data, error } = await admin().from("group_requests").update({ status: "no" }).eq("event_id", eventId).eq("id", requestId).eq("status", "waiting").select("id");
  if (error) throw new Error(`turning down failed: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Saves just what changed. A family is invited on WhatsApp when it has a mobile, as on its own page. */
export async function saveFamilyDetails(eventId: string, changes: DetailChange[]): Promise<void> {
  const results = await Promise.all(
    changes.map(({ id, ...c }) =>
      admin()
        .from("households")
        .update(c.mobile === undefined ? c : { ...c, invite_by_wa: !!c.mobile, invite_by_card: !c.mobile })
        .eq("event_id", eventId)
        .eq("id", id),
    ),
  );
  const bad = results.find((r) => r.error);
  if (bad) throw new Error(`saving guests' details failed: ${bad.error!.message}`);
}

/** The families as guessFamily takes them. */
export const guessList = (families: { id: string; name: string }[], members: Member[]): GuessFamily[] =>
  families.map((f) => ({ ...f, members: members.filter((m) => m.householdId === f.id && m.status === "in").map((m) => m.name) }));

/* ---------- Emails to people ---------- */

export async function tellThemTheyAreIn(event: { slug: string; name: string }, to: { name: string; email: string }, family: string, base: string) {
  return sendCardMail(to.email, `You can see ${event.name} now`, letInEmail({ name: to.name, event: event.name, family, url: `${base}/e/${event.slug}` }));
}

/** Lets in whoever is waiting with an email the host has just saved. Returns their names. */
export async function admitWaiting(eventId: string, base: string): Promise<string[]> {
  const waiting = await listWaiting(eventId);
  if (!waiting.length) return [];
  const { data: event, error } = await admin().from("events").select("slug, name_en, kind").eq("id", eventId).single();
  if (error) throw new Error(`event lookup failed: ${error.message}`);
  if (!hasFriends(event.kind)) return [];
  const names: string[] = [];
  for (const w of waiting) {
    if (!(await joinByEmail(eventId, w.userId, w.name, w.email))) continue;
    names.push(w.name);
    const m = (await listMembers(eventId)).find((x) => x.userId === w.userId);
    await tellThemTheyAreIn({ slug: event.slug, name: event.name_en }, w, m?.householdName ?? w.name, base);
  }
  return names;
}

/** The same, once the answer has gone back: for wherever a host saves an email. */
export async function admitWaitingLater(eventId: string): Promise<void> {
  const base = await publicBaseUrl();
  after(() => admitWaiting(eventId, base).catch((e) => console.error("letting in someone waiting failed", e)));
}

/** Emails each owner about everyone waiting: at once for the first, then at most once an hour. */
export async function sendDueNotices(base: string): Promise<number> {
  const { data, error } = await admin().rpc("claim_group_notices");
  if (error) throw new Error(`notices failed: ${error.message}`);
  let sent = 0;
  for (const { event_id: id } of (data ?? []) as { event_id: string }[]) {
    const [event, waiting, members, homes] = await Promise.all([
      admin().from("events").select("slug, name_en, hosts(user_id, role)").eq("id", id).single(),
      listWaiting(id),
      listMembers(id),
      admin().from("households").select("id, name_en").eq("event_id", id).range(0, 1999),
    ]);
    if (event.error || homes.error) throw new Error(`notice lookup failed: ${(event.error ?? homes.error)!.message}`);
    const owner = (event.data.hosts as { user_id: string; role: string }[]).find((h) => h.role === "owner");
    const user = owner && (await admin().auth.admin.getUserById(owner.user_id)).data.user;
    if (!user?.email || !waiting.length) continue;
    const families = guessList((homes.data ?? []).map((h) => ({ id: h.id as string, name: h.name_en as string })), members);
    const { subject, card } = groupNotice({
      event: event.data.name_en,
      waiting: waiting.map((w) => {
        const guess = guessFamily(w.name, families);
        return { name: w.name, guess, family: families.find((f) => f.id === guess.id)?.name ?? null };
      }),
      url: `${base}/host/e/${event.data.slug}/whatsapp#check`,
    });
    if ((await sendCardMail(user.email, subject, card)) === "sent") sent++;
    // Not sent: due again at the next round.
    else await admin().from("events").update({ group_notice_at: null }).eq("id", id);
  }
  return sent;
}
