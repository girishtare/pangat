"use server";

import { revalidatePath } from "next/cache";
import * as changes from "@/lib/eventChanges";
import { hostGate, type HostContext } from "@/lib/host";
import type { FormState } from "./actions";

async function tripOwner(slug: string, save: (host: HostContext) => Promise<changes.Done>): Promise<changes.Done> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, message: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  if (!gate.host.canManage) return { ok: false, message: "Only the event's owner can change this." };
  const r = await save(gate.host);
  if (r.ok) revalidatePath("/host", "layout");
  return r;
}

/** Where, food (the same for every day) and a line for each day. */
export async function saveTrip(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  return tripOwner(slug, (host) => changes.saveTrip(host, fd));
}

export async function saveTripDates(slug: string, first: string, last: string): Promise<changes.Done> {
  return tripOwner(slug, (host) => changes.saveTripDates(host, String(first), String(last)));
}
