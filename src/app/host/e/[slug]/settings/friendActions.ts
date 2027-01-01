"use server";

import { revalidatePath } from "next/cache";
import * as changes from "@/lib/eventChanges";
import type { FriendAccess } from "@/lib/friends";
import { hostGate, type HostContext } from "@/lib/host";

// What guests can see, and who has signed in: the event's owner only.

export type Answer = { ok: true; message: string } | { ok: false; error: string };

async function asOwner(slug: string, work: (host: HostContext) => Promise<changes.Done>): Promise<Answer> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, error: "Please sign in again." };
  if (!gate.host.canManage || !changes.canHaveFriends(gate.host)) return { ok: false, error: "Only the event’s owner can change this." };
  try {
    const r = await work(gate.host);
    revalidatePath(`/host/e/${slug}/settings`);
    revalidatePath(`/e/${slug}`, "layout");
    return r.ok ? { ok: true, message: r.message } : { ok: false, error: r.message };
  } catch (err) {
    console.error("friends' settings failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

export async function saveAccessAction(slug: string, a: FriendAccess): Promise<Answer> {
  return asOwner(slug, (host) => changes.setAccess(host, a));
}

export async function answerJoinAction(slug: string, memberId: string, yes: boolean): Promise<Answer> {
  return asOwner(slug, (host) => changes.answerJoin(host, memberId, yes));
}

export async function removeFriendAction(slug: string, memberId: string): Promise<Answer> {
  return asOwner(slug, (host) => changes.removeFriend(host, memberId));
}
