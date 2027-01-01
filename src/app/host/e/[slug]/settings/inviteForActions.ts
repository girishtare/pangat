"use server";

import { revalidatePath } from "next/cache";
import { changeInviteFor, inviteForPreview, type Done } from "@/lib/eventChanges";
import { hostGate, type HostContext } from "@/lib/host";
import type { ForChange } from "@/lib/inviteFor";

async function owner(slug: string): Promise<{ host: HostContext } | { ok: false; message: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, message: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  return gate.host.canManage ? { host: gate.host } : { ok: false, message: "Only the event's owner can change this." };
}

/** What the change would do; null when nobody's reply is touched, so it can be saved at once. */
export async function previewInviteFor(slug: string, to: string): Promise<{ ok: true; change: ForChange | null } | { ok: false; message: string }> {
  const who = await owner(slug);
  return "host" in who ? inviteForPreview(who.host, to) : who;
}

export async function saveInviteFor(slug: string, to: string): Promise<Done> {
  const who = await owner(slug);
  if (!("host" in who)) return who;
  const r = await changeInviteFor(who.host, to);
  if (r.ok) revalidatePath("/host", "layout");
  return r;
}
