"use server";

import { revalidatePath } from "next/cache";
import { clearAReply } from "@/lib/eventChanges";
import { hostGate } from "@/lib/host";

export type ClearState = { ok: boolean; message: string } | null;

/** Owner only: the household goes back to waiting and can reply again with the same link. */
export async function clearHouseholdReply(slug: string, householdId: string): Promise<ClearState> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, message: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  if (gate.host.role !== "owner") return { ok: false, message: "Only the event's owner can clear a reply." };
  const r = await clearAReply(gate.host, householdId);
  if (r.ok) {
    revalidatePath("/host", "layout");
    revalidatePath("/r/[token]", "page");
  }
  return r;
}
