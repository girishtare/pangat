"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { MAX_NAME } from "@/lib/friends";
import { friendGate } from "@/lib/guest";
import { signedInUser } from "@/lib/host";
import { isLinkCode } from "@/lib/outreach";
import { publicBaseUrl } from "@/lib/site";
import { getStore } from "@/lib/store";
import { askHost, groupTarget, holdReply, sendDueNotices } from "@/lib/store/group";
import { settleChange } from "@/lib/store/supabase";
import { MAX_HEADS, normalise } from "@/lib/validate";
import type { Answer } from "./actions";

const no = (error: string): Answer => ({ ok: false, error });
const FAILED = "That didn’t work. Check your connection and try again.";

/** Someone signed in, still outside the event their group link opens. */
async function outside(code: string) {
  const who = await signedInUser();
  if (!who.ok) return "Please sign in again.";
  const target = isLinkCode(code) ? await groupTarget(code) : null;
  if (!target?.works || target.event.ownerId === who.userId) return "This link no longer works. Ask whoever shared it for the new one.";
  return { who, target };
}

/** Their name, for the host to check. */
export async function tellHost(code: string, typed: string): Promise<Answer> {
  const name = String(typed ?? "").replace(/\s+/g, " ").trim();
  if (!name) return no("Type your name.");
  if (name.length > MAX_NAME) return no(`Keep your name to ${MAX_NAME} characters.`);
  try {
    const o = await outside(code);
    if (typeof o === "string") return no(o);
    await askHost(o.target.event.id, o.who.userId, name, o.who.email);
    const base = await publicBaseUrl();
    after(() => sendDueNotices(base).catch((e) => console.error("group notices failed", e)));
  } catch (err) {
    console.error("asking the host failed", err);
    return no(FAILED);
  }
  revalidatePath(`/g/${code}`);
  return { ok: true };
}

/** A reply given while waiting: 0 = can't come. */
export async function replyWaiting(code: string, heads: number): Promise<Answer> {
  if (!Number.isInteger(heads) || heads < 0 || heads > MAX_HEADS) return no("Check how many of you.");
  try {
    const o = await outside(code);
    if (typeof o === "string") return no(o);
    if (!o.target.canReply) return no("Replies are closed. Ask the host.");
    // Let in meanwhile: the page opens the event.
    await holdReply(o.target.event.id, o.who.userId, o.target.event.inviteFor === "person" ? Math.min(heads, 1) : heads);
  } catch (err) {
    console.error("reply while waiting failed", err);
    return no(FAILED);
  }
  revalidatePath(`/g/${code}`);
  return { ok: true };
}

/** "No, we can't", to everything, by someone who is in. */
export async function cantCome(slug: string): Promise<Answer> {
  const gate = await friendGate(slug);
  if (!gate.ok) return no("Please sign in again.");
  try {
    const store = getStore();
    const view = await store.getHouseholdByToken(gate.friend.household.token);
    if (!view) return no(FAILED);
    if (Date.now() > Date.parse(view.event.cutoffAt)) return no("Replies are closed. Ask the host.");
    const r = normalise(view.functions.map((f) => ({ functionId: f.id, coming: false, heads: 0, veg: 0, arrivalSlot: null })), view.functions);
    if (!r.ok) return no(FAILED);
    await store.saveResponses(view.household.id, r.answers, "link");
    if (view.saidBefore) await settleChange(view.household.id);
  } catch (err) {
    console.error("reply failed", err);
    return no(FAILED);
  }
  revalidatePath("/host", "layout");
  redirect(`/e/${slug}`);
}
