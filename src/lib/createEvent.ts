import "server-only";
import { randomInt } from "node:crypto";
import { istInputToIso, makeSlug } from "./events";
import { languagesFor } from "./languages";
import { asksFor, isInviteFor } from "./inviteFor";
import { checkNewEvent, defaultName, isNewKind, KIND_SETUP, type NewEventInput } from "./newEvent";
import { createEvent, MAX_OWNED_EVENTS, ownedEventCount, ownsEvent, slugTaken } from "./store/admin";
import { todayIst } from "./todo";
import { tripDates, tripDay } from "./trip";

// Making an event: the one set of rules behind the website's Create an event
// and the Android app's.

/** The form as sent. A trip's days are made here, from its first and last day. */
export interface NewEventForm {
  kind: string;
  secondLang: string;
  answers: Record<string, string>;
  nameEn: string;
  nameMr: string;
  date: string;
  last: string;
  cutoff: string;
  /** What happens, in order; not for a trip. */
  functions: { en: string; mr: string; date: string; time: string; food: string }[];
  /** A trip's food, and a line for each day (date → line). */
  food: string;
  plans: Record<string, string>;
  groups: string[];
  askArrival: boolean;
  /** Get-togethers and trips. Left out by apps older than the question: saved as not chosen. */
  inviteFor?: string;
}

export type Created = { ok: true; slug: string } | { ok: false; errors: string[]; fields: string[] };

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const tail = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const fail = (message: string): Created => ({ ok: false, errors: [message], fields: [] });

/** `mark`: the end of the event's address, picked by the app, so that a second try of the same event finds the first. */
export async function makeEvent(userId: string, form: NewEventForm, mark?: string): Promise<Created> {
  const { kind } = form;
  if (!isNewKind(kind)) return fail("Choose the kind of event.");
  const first = mark && makeSlug(form.nameEn, () => mark);
  if (first && (await ownsEvent(userId, first))) return { ok: true, slug: first };
  if ((await ownedEventCount(userId)) >= MAX_OWNED_EVENTS) {
    return fail(`You already run ${MAX_OWNED_EVENTS} events. Write to us if you need more.`);
  }

  const setup = KIND_SETUP[kind];
  // With no second language, no Marathi is stored, whatever the form sent.
  const secondLang = languagesFor(kind).find((l) => l === form.secondLang) ?? null;
  const second = (name: string) => (secondLang ? name : "");
  const trip = kind === "trip";
  const input: NewEventInput = {
    kind,
    answers: Object.fromEntries(setup.questions.map((q) => [q.key, form.answers[q.key] ?? ""])),
    nameEn: form.nameEn,
    nameMr: second(form.nameMr),
    date: form.date,
    last: trip ? form.last : undefined,
    cutoff: form.cutoff,
    functions: trip
      ? tripDates(form.date, form.last).map((date) => {
          const day = tripDay(date, secondLang);
          return { en: day.nameEn, mr: day.nameMr ?? "", date, time: "12:00", food: form.food, plan: form.plans[date] ?? "" };
        })
      : form.functions.map((f) => ({ ...f, mr: second(f.mr) })),
    groups: kind === "wedding" ? [] : form.groups,
    inviteFor: form.inviteFor,
  };
  const checked = checkNewEvent(input, todayIst());
  if (checked.errors.length) return { ok: false, ...checked };

  let slug = first || makeSlug(input.nameEn, tail);
  for (let i = 0; i < 5 && (await slugTaken(slug)); i++) slug = makeSlug(input.nameEn, tail);

  const wedding = kind === "wedding";
  const marathi = new Map(setup.groups.map(([en, mr]) => [en, defaultName(en, secondLang, mr) || null]));
  try {
    await createEvent({
      userId,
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
      inviteFor: asksFor(kind) && isInviteFor(form.inviteFor) ? form.inviteFor : null,
      // Slips and caterer numbers are for weddings until their stages; children is stage 3.
      switches: { askArrival: !trip && form.askArrival, useSlips: wedding, useNumbers: wedding, useExpenses: true },
    });
  } catch (err) {
    console.error("creating the event failed", err);
    return fail("Creating the event failed. Please try again.");
  }
  return { ok: true, slug };
}
