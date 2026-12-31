"use server";

import { SECOND_LANGUAGES } from "@/lib/languages";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { readEmails } from "@/lib/emails";
import { hasFriends } from "@/lib/friends";
import { MAX_LOCATION, MAX_NOTES, sameHousehold, normaliseMobile, parseSide } from "@/lib/guestlist";
import { hostGate, type HostContext } from "@/lib/host";
import { setPlaceNameMr, deleteHousehold, loadHousehold, saveOnBehalf, updateHousehold, type HouseholdDetail } from "@/lib/store/admin";
import { publicBaseUrl } from "@/lib/site";
import { admitWaiting } from "@/lib/store/group";
import { loadHouseholdKeys } from "@/lib/store/supabase";
import type { ArrivalSlot, FunctionInfo } from "@/lib/types";
import { MAX_HEADS, normalise } from "@/lib/validate";
import { SIDE_IN_TEXT } from "@/lib/sides";

export type FormState = { ok: boolean; message: string } | null;

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
/** The signed-in host, and the household, if this host may see it (their side, or both). */
async function access(slug: string, id: string): Promise<{ host: HostContext; hh: HouseholdDetail } | { error: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { error: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  const hh = await loadHousehold(gate.host.event.id, id);
  if (!hh || (gate.host.side && gate.host.side !== hh.side)) return { error: "That household isn't on your list." };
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

  const invited: FunctionInfo[] = host.functions
    .filter((f) => hh.functionIds.includes(f.id))
    .map((f) => ({ id: f.id, name: f.name, startsAt: f.startsAt, venue: f.venue, mapUrl: f.mapUrl, catered: f.catered, vegOnly: f.vegOnly }));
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

  const result = normalise(answers, invited);
  if (!result.ok) {
    const message =
      result.error === "heads_required"
        ? "For a function they are coming to, enter at least 1 person."
        : result.error === "veg_exceeds_heads"
          ? "Vegetarian can't be more than the number of people."
          : "Answer every function they are invited to.";
    return { ok: false, message };
  }
  await saveOnBehalf(hh.id, result.answers, host.userId);
  return done("Reply saved. What you changed is marked as entered by a host.");
}

export async function saveHousehold(slug: string, id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await access(slug, id);
  if ("error" in who) return { ok: false, message: who.error };
  const { host, hh } = who;

  const nameEn = text(fd.get("nameEn"));
  const nameMr = text(fd.get("nameMr")) || null;
  if (!nameEn || nameEn.length > 120) return { ok: false, message: "Enter the household's name (up to 120 characters)." };
  if (nameMr && nameMr.length > 120) return { ok: false, message: "The name in the second language is too long." };

  const party = host.event.kind !== "wedding";
  const side = party ? null : (host.side ?? parseSide(text(fd.get("side"))));
  if (!party && !side) return { ok: false, message: "Choose bride or groom." };
  // The form of a get-together or trip has no group field: leave the group as it is (undefined), don't clear it.
  const groupId = party && fd.has("group") ? (host.event.groups.find((g) => g.id === text(fd.get("group")))?.id ?? null) : undefined;

  const mob = normaliseMobile(text(fd.get("mobile")));
  if (!mob.ok) return { ok: false, message: "That mobile number doesn't look right." };

  const read = readEmails(fd.get("email"));
  if (!read.ok) return { ok: false, message: read.error };
  const emails = hasFriends(host.event.kind) && fd.has("email") ? read.value : undefined;

  const location = text(fd.get("location")) || null;
  if (location && location.length > MAX_LOCATION) return { ok: false, message: `Keep the location short (up to ${MAX_LOCATION} characters), e.g. "Borivali, Mumbai".` };
  const notes = text(fd.get("notes")) || null;
  if (notes && notes.length > MAX_NOTES) return { ok: false, message: `Comments / Notes can be up to ${MAX_NOTES} characters.` };

  const langRaw = text(fd.get("lang"));
  const slipLang = langRaw === "en" || langRaw === "mr" || langRaw === "both" ? langRaw : null;
  if (!slipLang) return { ok: false, message: "Choose a language." };
  // Events without slips invite on WhatsApp, or by hand when there is no mobile.
  const by = party ? [mob.value ? "whatsapp" : "card"] : fd.getAll("inviteBy").map(String);
  const inviteBy = { card: by.includes("card"), wa: by.includes("whatsapp") };
  if (!inviteBy.card && !inviteBy.wa) return { ok: false, message: "Choose how to send the invitation: card, WhatsApp or both." };
  if (inviteBy.wa && !text(fd.get("mobile"))) return { ok: false, message: "Enter a phone number to invite them on WhatsApp." };

  const capRaw = text(fd.get("cap"));
  const cap = capRaw === "" ? null : Number(capRaw);
  if (cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > MAX_HEADS)) return { ok: false, message: `Guest Count must be from 1 to ${MAX_HEADS}, or blank.` };

  const valid = new Set(host.functions.map((f) => f.id));
  const functionIds = host.event.kind === "trip" ? [...valid] : fd.getAll("functions").map(String).filter((f) => valid.has(f));
  const replied = hh.responses.map((r) => r.functionId);
  for (const f of replied) if (!functionIds.includes(f)) functionIds.push(f); // can't uninvite after a reply
  if (functionIds.length === 0) return { ok: false, message: "Tick at least one function." };

  const others = (await loadHouseholdKeys(host.event.id)).filter((k) => k.id !== hh.id);
  if (others.some((o) => sameHousehold(o, { side, nameEn, mobile: mob.value, location }))) {
    return { ok: false, message: party ? "Another family has that name. Add a different mobile or location to tell them apart." : "Another household on this side has that name. Add a different mobile or location to tell them apart." };
  }
  const sameMobile = mob.value ? others.find((o) => o.mobile === mob.value) : undefined;
  if (sameMobile && sameMobile.side === side) return { ok: false, message: party ? "Another family already has that mobile." : "Another household on this side already has that mobile." };

  const taken = emails?.map((e) => ({ e, by: others.find((o) => o.emails?.includes(e)) })).find((x) => x.by);
  if (taken) return { ok: false, message: `${taken.e} is already saved for ${taken.by!.nameEn}.` };

  await updateHousehold(host.event.id, hh.id, { side, groupId, nameEn, nameMr, mobile: mob.value, softCap: cap, location, notes, slipLang, inviteBy, emails }, functionIds);
  // Someone may be waiting with the email just saved.
  if (emails?.length) {
    const base = await publicBaseUrl();
    after(() => admitWaiting(host.event.id, base).catch((e) => console.error("letting in someone waiting failed", e)));
  }

  // The place in Marathi (owner, 19 Nov): kept per event, keyed by the place as typed; owner only.
  let placeNote = "";
  const placeMr = text(fd.get("locationMr")).slice(0, 80);
  if (location && placeMr && host.event.placeNamesMr[location] !== placeMr) {
    if (host.canManage) {
      const before = await setPlaceNameMr(host.event.id, location, placeMr);
      if (before) placeNote = ` ${SECOND_LANGUAGES[host.event.secondLang ?? "mr"].name} for ${location} updated for every household there.`;
    } else placeNote = " The place in the second language wasn't saved: only the owner can save a new one.";
  }
  return done((sameMobile?.side ? `Saved. Note: this mobile is also on the ${SIDE_IN_TEXT[sameMobile.side]}.` : "Saved.") + placeNote);
}

export async function removeHousehold(slug: string, id: string, _prev: FormState): Promise<FormState> {
  const who = await access(slug, id);
  if ("error" in who) return { ok: false, message: who.error };
  if (who.hh.responses.length > 0) {
    return { ok: false, message: "This household has replied, so it can't be deleted. Mark them as not coming instead." };
  }
  await deleteHousehold(who.host.event.id, who.hh.id);
  revalidatePath("/host", "layout");
  redirect(`/host/e/${slug}/guests`);
}
