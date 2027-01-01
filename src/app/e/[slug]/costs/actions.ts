"use server";

import { revalidatePath } from "next/cache";
import * as changes from "@/lib/costChanges";
import type { FriendExpense } from "@/lib/friends";
import { friendGate } from "@/lib/guest";

// What a signed-in friend can do with the costs: add what their own family
// paid, change or remove only that, and say they have paid someone back. The
// rules are in src/lib/costChanges.ts, shared with the Android app.

export type Result = { ok: true; id?: string } | { ok: false; error: string };

const STALE = "This changed a moment ago. Look at the costs again, then try once more.";

async function asFriend(slug: string, work: (c: changes.FriendBook) => Promise<changes.Outcome>): Promise<Result> {
  try {
    const gate = await friendGate(slug);
    if (!gate.ok) return { ok: false, error: gate.reason === "signed_out" ? "Please sign in again." : "You can’t see this event any more." };
    const c = await changes.friendBook(gate.friend, gate.userId);
    if (typeof c === "string") return { ok: false, error: c };
    const r = await work(c);
    if (changes.refused(r)) return { ok: false, error: typeof r === "string" ? r : STALE };
    revalidatePath(`/e/${slug}/costs`);
    revalidatePath(`/host/e/${slug}/expenses`);
    return r ?? { ok: true };
  } catch (err) {
    console.error("friends' costs action failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

/* ---------- What they paid ---------- */

export async function saveFriendExpense(slug: string, sent: FriendExpense): Promise<Result> {
  return asFriend(slug, (c) => changes.saveOwnExpense(c, sent));
}

export async function removeFriendExpense(slug: string, id: string, version: number): Promise<Result> {
  return asFriend(slug, (c) => changes.removeOwnExpense(c, id, version));
}

/* ---------- The bill ---------- */

type Upload = { ok: true; url: string; path: string } | { ok: false; message: string };

export async function friendBillStart(slug: string, id: string, size: number, type: string): Promise<Upload> {
  let target: { url: string; path: string } | null = null;
  const r = await asFriend(slug, async (c) => {
    const e = changes.own(c, id);
    if (changes.refused(e)) return e;
    const t = await changes.startBill(c.eventId, e.id, size, type);
    if (typeof t === "string") return t;
    target = t;
  });
  return r.ok && target ? { ok: true, ...(target as { url: string; path: string }) } : { ok: false, message: r.ok ? STALE : r.error };
}

export async function friendBillDone(slug: string, id: string, path: string): Promise<{ ok: boolean; message: string }> {
  const r = await asFriend(slug, async (c) => {
    const e = changes.own(c, id);
    return changes.refused(e) ? e : changes.attachBill(c.eventId, e.id, path);
  });
  return r.ok ? { ok: true, message: "Bill attached." } : { ok: false, message: r.error };
}

/* ---------- Paying each other ---------- */

/** "I've paid": nothing counts until the person owed says it arrived. Only an amount the page is asking for now. */
export async function markPaid(slug: string, t: { to: string; amount: number; kind: "settle" | "advance"; method: "upi" | "cash" }): Promise<Result> {
  return asFriend(slug, (c) => changes.sayPaid(c, t));
}

export async function undoPaid(slug: string, id: string): Promise<Result> {
  return asFriend(slug, (c) => changes.unsayPaid(c, id));
}

export async function answerPaid(slug: string, id: string, arrived: boolean): Promise<Result> {
  return asFriend(slug, (c) => changes.answerOwnClaim(c, id, arrived));
}

export async function saveMyUpi(slug: string, upi: string): Promise<Result> {
  return asFriend(slug, (c) => changes.saveOwnUpi(c, upi));
}
