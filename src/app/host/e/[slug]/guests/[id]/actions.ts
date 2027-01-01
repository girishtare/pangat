"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { householdFor, recordAnswers, removeFamily, saveDetails } from "@/lib/guestChanges";
import { hostGate, type HostContext } from "@/lib/host";
import type { HouseholdDetail } from "@/lib/store/admin";
import type { ArrivalSlot } from "@/lib/types";
import { MAX_HEADS } from "@/lib/validate";

export type FormState = { ok: boolean; message: string } | null;

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
/** The signed-in host, and the household, if this host may see it (their side, or both). */
async function access(slug: string, id: string): Promise<{ host: HostContext; hh: HouseholdDetail } | { error: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { error: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  const hh = await householdFor(gate.host, id);
  if (!hh) return { error: "That household isn't on your list." };
  return { host: gate.host, hh };
}

const done = (message: string): FormState => {
  revalidatePath("/host", "layout");
  return { ok: true, message };
};

/** A reply taken over the phone or in person. Allowed after the guests' cut-off. */
export async function recordReply(slug: string, id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await access(slug, id);
  if ("error" in who) return { ok: false, message: who.error };
  const { host, hh } = who;

  const invited = host.functions.filter((f) => hh.functionIds.includes(f.id));
  const answers = [];
  for (const f of invited) {
    const coming = text(fd.get(`coming_${f.id}`));
    if (coming !== "yes" && coming !== "no") return { ok: false, message: `${f.name.en}: choose Coming or Not coming.` };
    const heads = Number(text(fd.get(`heads_${f.id}`)) || "0");
    const veg = Number(text(fd.get(`veg_${f.id}`)) || "0");
    if (!Number.isInteger(heads) || !Number.isInteger(veg) || heads < 0 || veg < 0 || heads > MAX_HEADS || veg > MAX_HEADS) {
      return { ok: false, message: `${f.name.en}: people and vegetarian must be whole numbers up to ${MAX_HEADS}.` };
    }
    const slot = text(fd.get(`arrival_${f.id}`));
    const arrivalSlot = (["early", "on_time", "late"] as const).includes(slot as ArrivalSlot) ? (slot as ArrivalSlot) : null;
    answers.push({ functionId: f.id, coming: coming === "yes", heads, veg, arrivalSlot });
  }

  const result = await recordAnswers(host, hh, answers);
  return result.ok ? done(result.message) : result;
}

export async function saveHousehold(slug: string, id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await access(slug, id);
  if ("error" in who) return { ok: false, message: who.error };
  const result = await saveDetails(who.host, who.hh, fd);
  return result.ok ? done(result.message) : result;
}

export async function removeHousehold(slug: string, id: string, _prev: FormState): Promise<FormState> {
  const who = await access(slug, id);
  if ("error" in who) return { ok: false, message: who.error };
  const result = await removeFamily(who.host, who.hh);
  if (!result.ok) return result;
  revalidatePath("/host", "layout");
  redirect(`/host/e/${slug}/guests`);
}
