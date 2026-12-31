"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { istInputToIso, makeSlug } from "@/lib/events";
import { signedInUser } from "@/lib/host";
import { languagesFor } from "@/lib/languages";
import { checkNewEvent, defaultName, isNewKind, KIND_SETUP, type NewEventInput } from "@/lib/newEvent";
import { tripDates, tripDay } from "@/lib/trip";
import { createEvent, MAX_OWNED_EVENTS, ownedEventCount, slugTaken } from "@/lib/store/admin";

export type NewEventState = { errors: string[]; fields: string[] } | null;

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const tail = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const fail = (message: string): NewEventState => ({ errors: [message], fields: [] });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export async function createEventAction(_prev: NewEventState, fd: FormData): Promise<NewEventState> {
  const who = await signedInUser();
  if (!who.ok) return fail(who.reason === "demo" ? "Events can't be created in demo mode." : "Please sign in again.");

  const kind = text(fd.get("kind"));
  if (!isNewKind(kind)) return fail("Choose the kind of event.");
  if ((await ownedEventCount(who.userId)) >= MAX_OWNED_EVENTS) {
    return fail(`You already run ${MAX_OWNED_EVENTS} events. Write to us if you need more.`);
  }

  const setup = KIND_SETUP[kind];
  // With no second language, no Marathi is stored, whatever the form sent.
  const chosen = text(fd.get("secondLang"));
  const secondLang = languagesFor(kind).find((l) => l === chosen) ?? null;
  const marathiText = (name: string) => (secondLang ? text(fd.get(name)) : "");
  const trip = kind === "trip";
  const first = text(fd.get("date"));
  const last = trip ? text(fd.get("last")) : undefined;
  const input: NewEventInput = {
    kind,
    answers: Object.fromEntries(setup.questions.map((q) => [q.key, text(fd.get(`q_${q.key}`))])),
    nameEn: text(fd.get("nameEn")),
    nameMr: marathiText("nameMr"),
    date: first,
    last,
    cutoff: text(fd.get("cutoff")),
    // One "row" per ticked function, in the order on the page.
    functions: trip
      ? tripDates(first, last!).map((date) => {
          const day = tripDay(date, secondLang);
          return { en: day.nameEn, mr: day.nameMr ?? "", date, time: "12:00", food: text(fd.get("food")), plan: text(fd.get(`plan_${date}`)) };
        })
      : fd.getAll("row").map((id) => ({
      en: text(fd.get(`fnEn_${id}`)),
      mr: marathiText(`fnMr_${id}`),
      date: text(fd.get(`fnDate_${id}`)),
      time: text(fd.get(`fnTime_${id}`)),
      food: text(fd.get(`fnFood_${id}`)),
    })),
    groups: kind === "wedding" ? [] : fd.getAll("group").map(text),
  };
  const checked = checkNewEvent(input, today());
  if (checked.errors.length) return checked;

  let slug = makeSlug(input.nameEn, tail);
  for (let i = 0; i < 5 && (await slugTaken(slug)); i++) slug = makeSlug(input.nameEn, tail);

  const wedding = kind === "wedding";
  const marathi = new Map(setup.groups.map(([en, mr]) => [en, defaultName(en, secondLang, mr) || null]));
  try {
    await createEvent({
      userId: who.userId,
      slug,
      nameEn: input.nameEn,
      nameMr: input.nameMr || null,
      cutoffAt: istInputToIso(`${input.cutoff}T23:59`)!,
      functions: input.functions.map((f, i) => ({
        nameEn: f.en,
        nameMr: f.mr || null,
        startsAt: istInputToIso(`${f.date}T${f.time}`)!,
        venue: input.answers.where || null,
        mapUrl: input.answers.map || null,
        catered: f.food !== "none",
        vegOnly: f.food === "veg",
        plan: f.plan || null,
        sortOrder: i + 1,
      })),
      kind,
      secondLang,
      groups: input.groups.map((en, i) => ({ nameEn: en, nameMr: marathi.get(en) ?? null, sortOrder: i + 1 })),
      // Slips and caterer numbers are for weddings until their stages; children is stage 3.
      switches: { askArrival: !trip && fd.get("askArrival") === "on", useSlips: wedding, useNumbers: wedding, useExpenses: true },
    });
  } catch (err) {
    console.error("createEventAction failed", err);
    return fail("Creating the event failed. Please try again.");
  }
  redirect(wedding ? `/host/e/${slug}/settings` : `/host/e/${slug}`);
}
