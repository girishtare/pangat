"use server";

import { revalidatePath } from "next/cache";
import { hostGate, type HostContext } from "@/lib/host";
import { changeTripDates, saveTripDetails } from "@/lib/store/admin";
import { dateOf, MAX_PLAN, tripDates, tripDay, tripLength, tripRange } from "@/lib/trip";
import { dayMonth } from "@/lib/when";
import type { FormState } from "./actions";

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();

async function tripOwner(slug: string): Promise<HostContext | string> {
  const gate = await hostGate(slug);
  if (!gate.ok) return gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again.";
  if (!gate.host.canManage) return "Only the event's owner can change this.";
  if (gate.host.event.kind !== "trip") return "This event isn't a trip.";
  return gate.host;
}

/** Where, food (the same for every day) and a line for each day. */
export async function saveTrip(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const host = await tripOwner(slug);
  if (typeof host === "string") return { ok: false, message: host };
  const venue = text(fd.get("venue")) || null;
  const mapUrl = text(fd.get("mapUrl")) || null;
  const food = String(fd.get("food"));
  if (venue && venue.length > 200) return { ok: false, message: "The place is too long." };
  if (mapUrl && !/^https:\/\/\S{4,500}$/.test(mapUrl)) return { ok: false, message: "The map link must start with https://" };
  if (!["both", "veg", "none"].includes(food)) return { ok: false, message: "Choose what food there is." };
  const plans = host.functions.map((f) => ({ id: f.id, plan: text(fd.get(`plan_${f.id}`)) || null }));
  if (plans.some((p) => (p.plan ?? "").length > MAX_PLAN)) return { ok: false, message: `Keep the plan for a day to ${MAX_PLAN} characters.` };
  await saveTripDetails(host.event.id, { venue, mapUrl, catered: food !== "none", vegOnly: food === "veg" }, plans);
  revalidatePath("/host", "layout");
  return { ok: true, message: "Saved. Guests see any change on their link now." };
}

export async function saveTripDates(slug: string, first: string, last: string): Promise<{ ok: boolean; message: string }> {
  const host = await tripOwner(slug);
  if (typeof host === "string") return { ok: false, message: host };
  const length = tripLength(String(first), String(last));
  if (!length?.ok) return { ok: false, message: length?.text ?? "Choose the first and the last day." };
  const closes = dateOf(host.event.cutoffAt);
  if (closes > first) return { ok: false, message: `Replies close on ${dayMonth(closes)}, after the new first day. Change that first, under Event.` };
  const days = tripDates(first, last).map((d) => tripDay(d, host.event.secondLang));
  try {
    await changeTripDates(host.event.id, days);
  } catch (err) {
    console.error("saveTripDates failed", err);
    return { ok: false, message: "Changing the dates failed. Nothing was changed. Please try again." };
  }
  revalidatePath("/host", "layout");
  return { ok: true, message: `The trip is now ${tripRange(days.map((d) => d.startsAt))}.` };
}
