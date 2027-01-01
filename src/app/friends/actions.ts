"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { safeNext } from "@/lib/auth";
import { letInEmail, MAX_NAME, mid, readCode } from "@/lib/friends";
import { friendGate } from "@/lib/guest";
import { signedInUser } from "@/lib/host";
import { sendCardMail } from "@/lib/mail";
import { isLinkCode } from "@/lib/outreach";
import { publicBaseUrl } from "@/lib/site";
import { isDemo } from "@/lib/store";
import { countGroupCode, groupTarget, isSavedEmail } from "@/lib/store/group";
import { countCode, joinFamily, joinTarget, letIn, listMembers, putOut, wantsCode } from "@/lib/store/friends";
import { codeClient, hostClient } from "@/lib/supabase/session";
import { isPlausibleToken } from "@/lib/token";

// Signing in as a friend, and joining a family. No passwords: Google, or a
// code by email.

export type Answer = { ok: true } | { ok: false; error: string };
/** The link someone signs in from; null: none. */
export type SignInFrom = { token: string } | { group: string } | null;
const no = (error: string): Answer => ({ ok: false, error });
const NOT_NOW = "Sign-in isn’t working right now. Please try again in a few minutes.";
const emailOf = (v: unknown) => z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(v);

/** Google, coming back to `next` (their family's link, or the event they opened). */
export async function googleTo(next: string): Promise<void> {
  const to = safeNext(next);
  const bad = `${to}${to.includes("?") ? "&" : "?"}error=google`;
  const supabase = await hostClient();
  if (!supabase) redirect(bad);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await publicBaseUrl()}/auth/callback?next=${encodeURIComponent(to)}`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) {
    console.error("google sign-in failed", error?.status, error?.code);
    redirect(bad);
  }
  redirect(data.url);
}

/**
 * Emails a code. With a family's or a group's link the login is made if
 * they have none; without one (`from` null) only existing logins and emails a host has saved
 * for a guest get a code, and the answer is the same either way, so this can't tell anyone who uses Pangat.
 */
export async function sendCode(from: SignInFrom, address: string): Promise<Answer> {
  const email = emailOf(address);
  if (!email.success) return no("Check the email address.");
  if (isDemo()) return no("Sign-in needs a database.");
  try {
    if (from && "group" in from) {
      const target = isLinkCode(from.group) ? await groupTarget(from.group) : null;
      if (!target?.works) return no("This link no longer works. Ask whoever shared it for the new one.");
      if (!(await countGroupCode(target.event.id))) return no("This link has sent a lot of codes in the last hour. Try again later, or continue with Google.");
    } else if (from) {
      const target = isPlausibleToken(from.token) ? await joinTarget(from.token) : null;
      if (!target?.event.access.signIn) return no("Sign-in is off for this event.");
      if (!(await countCode(target.householdId))) return no("This link has sent several codes in the last hour. Try again later, or continue with Google.");
    }
    const supabase = await codeClient("send");
    if (!supabase) return no(NOT_NOW);
    await wantsCode(email.data);
    const { error } = await supabase.auth.signInWithOtp({ email: email.data, options: { shouldCreateUser: from !== null || (await isSavedEmail(email.data)), data: { friend: true } } });
    if (!error || (from === null && (error.code === "otp_disabled" || error.code === "user_not_found"))) return { ok: true };
    console.error("code not sent", error.status, error.code);
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") return no("Too many codes just now. Wait a minute and try again, or continue with Google.");
    return no(error.status && error.status < 500 && error.code === "email_address_invalid" ? "Check the email address." : NOT_NOW);
  } catch (err) {
    console.error("code not sent", err);
    return no(NOT_NOW);
  }
}

/** Checks the code; the right one signs this browser in. */
export async function checkCode(address: string, digits: string): Promise<Answer> {
  const email = emailOf(address);
  const token = readCode(digits);
  if (!email.success) return no("Check the email address.");
  if (!token) return no("Type the whole code from the email.");
  const supabase = await codeClient("check");
  if (!supabase) return no(NOT_NOW);
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token, type: "email" });
  if (!error) return { ok: true };
  if (error.code === "over_request_rate_limit") return no("Too many tries just now. Wait a few minutes and try again.");
  if (error.status && error.status >= 500) {
    console.error("code check failed", error.status, error.code);
    return no(NOT_NOW);
  }
  return no("That code isn’t right, or it’s too old. Check it, or send a new one.");
}

/** Signs out and comes back to the same page, to use another email. */
export async function signOutTo(next: string): Promise<void> {
  const supabase = await hostClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect(safeNext(next));
}

/** Joins the family whose link this is. The first in at once; others wait for a yes. */
export async function joinAs(token: string, typed: string): Promise<Answer> {
  const name = String(typed ?? "").replace(/\s+/g, " ").trim();
  if (!name) return no("Type your name.");
  if (name.length > MAX_NAME) return no(`Keep your name to ${MAX_NAME} characters.`);
  const who = await signedInUser();
  if (!who.ok) return no("Please sign in again.");
  let slug: string;
  try {
    const target = isPlausibleToken(token) ? await joinTarget(token) : null;
    if (!target?.event.access.signIn || target.event.ownerId === who.userId) return no("Sign-in is off for this event.");
    const status = await joinFamily(target.event.id, target.householdId, who.userId, name, who.email);
    if (status === "full") return no(`Several people are already waiting to join this family. Ask ${mid(target.event.hostName)} first.`);
    if (status === "asking" || status === "other") {
      revalidatePath(`/join/${token}`);
      return { ok: true };
    }
    slug = target.event.slug;
  } catch (err) {
    console.error("joining failed", err);
    return no("That didn’t work. Check your connection and try again.");
  }
  redirect(`/e/${slug}`);
}

/** Someone already in answers a person asking to join their family. */
export async function answerAsk(slug: string, memberId: string, yes: boolean): Promise<Answer> {
  const gate = await friendGate(slug);
  if (!gate.ok) return no("Please sign in again.");
  const { event, household } = gate.friend;
  try {
    const m = (await listMembers(event.id, household.id)).find((x) => x.id === memberId && x.status === "asking");
    if (!m) return no("That was already answered.");
    if (yes) {
      const r = await letIn(event.id, m.id);
      if (r === "full") return no("Two people from your family are already in.");
      if (r === "in") await sendCardMail(m.email, `You can see ${event.name} now`, letInEmail({ name: m.name, event: event.name, family: household.name, url: `${await publicBaseUrl()}/e/${event.slug}` }));
    } else await putOut(event.id, m.id, "asking");
  } catch (err) {
    console.error("answering a request failed", err);
    return no("That didn’t save. Check your connection and try again.");
  }
  revalidatePath(`/e/${slug}`);
  return { ok: true };
}
