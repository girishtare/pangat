"use server";

import { redirect } from "next/navigation";
import { makeEvent } from "@/lib/createEvent";
import { signedInUser } from "@/lib/host";

export type NewEventState = { errors: string[]; fields: string[] } | null;

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
const starting = (fd: FormData, prefix: string) => Object.fromEntries([...fd.keys()].filter((k) => k.startsWith(prefix)).map((k) => [k.slice(prefix.length), text(fd.get(k))]));

/** The rules are in src/lib/createEvent.ts, which the Android app uses too. */
export async function createEventAction(_prev: NewEventState, fd: FormData): Promise<NewEventState> {
  const who = await signedInUser();
  if (!who.ok) return { errors: [who.reason === "demo" ? "Events can't be created in demo mode." : "Please sign in again."], fields: [] };

  const kind = text(fd.get("kind"));
  const r = await makeEvent(who.userId, {
    kind,
    secondLang: text(fd.get("secondLang")),
    answers: starting(fd, "q_"),
    nameEn: text(fd.get("nameEn")),
    nameMr: text(fd.get("nameMr")),
    date: text(fd.get("date")),
    last: text(fd.get("last")),
    cutoff: text(fd.get("cutoff")),
    // One "row" per ticked function, in the order on the page.
    functions: fd.getAll("row").map((id) => ({
      en: text(fd.get(`fnEn_${id}`)),
      mr: text(fd.get(`fnMr_${id}`)),
      date: text(fd.get(`fnDate_${id}`)),
      time: text(fd.get(`fnTime_${id}`)),
      food: text(fd.get(`fnFood_${id}`)),
    })),
    food: text(fd.get("food")),
    plans: starting(fd, "plan_"),
    groups: fd.getAll("group").map(text),
    askArrival: fd.get("askArrival") === "on",
    inviteFor: text(fd.get("inviteFor")),
  });
  if (!r.ok) return { errors: r.errors, fields: r.fields };
  redirect(kind === "wedding" ? `/host/e/${r.slug}/settings` : `/host/e/${r.slug}`);
}
