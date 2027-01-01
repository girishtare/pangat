"use server";

import { revalidatePath } from "next/cache";
import * as changes from "@/lib/eventChanges";
import type { Done, Invited } from "@/lib/eventChanges";
import { hostGate, type HostContext } from "@/lib/host";
import { cardTypeOf, parseLayout, type NameLayout } from "@/lib/cardName";
import type { Side } from "@/lib/types";
import {
  CARD_MAX_BYTES,
  CARD_TYPES,
  cardExists,
  cardSignedUrl,
  cardUploadTarget,
  namedCardDownloads,
  namedCardJobs,
  cardPagesStored,
  cardPagesUploadTargets,
  namedCardsReady,
  namedCardStored,
  namedCardUploadTargets,
  type CardLang,
  deleteNamedCards,
  deleteEvent,
  setCard,
  setCardNameLayout,
  setPlaceNamesMr,
} from "@/lib/store/admin";

export type FormState = { ok: boolean; message: string } | null;

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();

async function manager(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { error: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  if (!gate.host.canManage) return { error: "Only the event's owner can change this." };
  return { host: gate.host };
}

const done = (message: string): FormState => {
  revalidatePath("/host", "layout");
  return { ok: true, message };
};

/** A trip's functions are its days: they change under "When and where" (tripActions.ts). */
async function functionManager(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const who = await manager(slug);
  return "host" in who && who.host.event.kind === "trip" ? { error: "A trip's days change under When and where." } : who;
}

/** The rules are in src/lib/eventChanges.ts, which the Android app uses too. */
const changed = <T extends Done>(r: T): T => {
  if (r.ok) revalidatePath("/host", "layout");
  return r;
};

export async function saveEvent(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await manager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.saveEvent(who.host, fd));
}

export async function saveFunction(slug: string, functionId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await functionManager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.saveFunction(who.host, functionId, fd));
}

export async function removeFunction(slug: string, functionId: string, _prev: FormState): Promise<FormState> {
  const who = await functionManager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.removeFunction(who.host, functionId));
}

export async function createFunction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await functionManager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.createFunction(who.host, fd));
}

/* ---------- Hosts ---------- */

export type InviteState = Invited | null;

export async function inviteHost(slug: string, _prev: InviteState, fd: FormData): Promise<InviteState> {
  const who = await manager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.inviteHost(who.host, fd));
}

/** Edit a host: name and mobile; a co-owner's side too. */
export async function editHost(slug: string, userId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await manager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.editHost(who.host, userId, fd));
}

export async function dropHost(slug: string, userId: string, _prev: FormState): Promise<FormState> {
  const who = await manager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.dropHost(who.host, userId));
}

/** A fresh invitation link for a co-owner who has never signed in. */
export async function resendHostInvite(slug: string, userId: string, _prev: FormState): Promise<FormState> {
  const who = await manager(slug);
  return "error" in who ? { ok: false, message: who.error } : changed(await changes.resendHostInvite(who.host, userId));
}

/* ---------- Deleting the event ---------- */

/** The owner deletes the whole event, after the pop-up's warning and 5-second countdown. */
export async function removeEvent(slug: string): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  await deleteEvent(who.host.event.id);
  revalidatePath("/host", "layout");
  return { ok: true, message: "Deleted." };
}

/* ---------- Invitation card (PDF) ---------- */

const cardLang = (v: string): CardLang | null => (v === "en" || v === "mr" ? v : null);
const cardSide = (v: string): Side | null => (v === "bride" || v === "groom" ? v : null);

/** Step 1 of an upload: a one-time link the browser sends the card (PDF or image) to (owner only). */
export async function cardUploadStart(
  slug: string,
  side: string,
  lang: string,
  size: number,
  type: string,
): Promise<{ ok: true; url: string; path: string } | { ok: false; message: string }> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const l = cardLang(lang);
  const sd = cardSide(side);
  if (!l || !sd) return { ok: false, message: "Choose a side, and English or Marathi." };
  const ext = CARD_TYPES[type];
  if (!ext) return { ok: false, message: "Please choose a PDF, or a JPG, PNG or WebP image." };
  if (size === 0) return { ok: false, message: "That file is empty. Choose another one." };
  if (!(size > 0 && size <= CARD_MAX_BYTES)) return { ok: false, message: "The card must be under 20 MB." };
  const t = await cardUploadTarget(who.host.event.id, sd, l, ext);
  return { ok: true, url: t.url, path: t.path };
}

/** Step 2: the browser has uploaded it; record it on the event (the old file is deleted). */
export async function cardUploadDone(slug: string, side: string, lang: string, path: string): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const l = cardLang(lang);
  const sd = cardSide(side);
  if (!l || !sd || !path.startsWith(`${who.host.event.id}/${sd}-${l}-`) || !Object.values(CARD_TYPES).some((e) => path.endsWith(`.${e}`))) {
    return { ok: false, message: "That upload doesn't belong to this event." };
  }
  if (!(await cardExists(path))) return { ok: false, message: "The upload didn't arrive. Please try again." };
  await setCard(who.host.event.id, sd, l, path);
  return done(l === "en" ? "English card saved." : "Marathi card saved.");
}

export async function cardRemove(slug: string, side: string, lang: string): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const l = cardLang(lang);
  const sd = cardSide(side);
  if (!l || !sd) return { ok: false, message: "Choose a side, and English or Marathi." };
  await setCard(who.host.event.id, sd, l, null);
  return done("Card removed.");
}

/* ---------- Guests' named cards, made ahead (owner, 3 Dec) ---------- */

export interface NamedCardTask {
  householdId: string;
  lang: CardLang;
  name: string;
  source: string;
  layout: NameLayout;
  lines: string[];
  fingerprint: string;
}

export type NamedCardsState =
  | {
      ok: true;
      total: number;
      ready: number;
      todo: NamedCardTask[];
      /** PDF cards whose plain pages still need their pictures. */
      pagesTodo: string[];
      sources: Record<string, { url: string; type: string }>;
    }
  | { ok: false; message: string };

/** What is made and what still needs making, with links to the event's cards to make them from (owner only). */
export async function namedCardsToMake(slug: string): Promise<NamedCardsState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const jobs = await namedCardJobs(who.host.event.id);
  const ready = await namedCardsReady(who.host.event.id, jobs);
  const todo = jobs.filter((j) => !ready.jobs.has(j.file));
  const pagesTodo = [...new Set(jobs.map((j) => j.source))].filter((src) => cardTypeOf(src) === "application/pdf" && !ready.pages.has(src));
  const sources: Record<string, { url: string; type: string }> = {};
  for (const path of new Set([...todo.map((j) => j.source), ...pagesTodo])) sources[path] = { url: await cardSignedUrl(path), type: cardTypeOf(path) };
  return {
    ok: true,
    total: jobs.length,
    ready: jobs.length - todo.length,
    todo: todo.map(({ householdId, lang, name, source, layout, lines, fingerprint }) => ({ householdId, lang, name, source, layout, lines, fingerprint })),
    pagesTodo,
    sources,
  };
}

/**
 * Deletes every stored named card and page picture of the event (owner, 5 Dec:
 * "delete those available. I will make cards again"). The uploaded cards and
 * where the name goes stay; until the cards are made again, guests' phones make
 * their own.
 */
export async function namedCardsDeleteAll(slug: string): Promise<{ ok: boolean; message: string }> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const failed = await deleteNamedCards(who.host.event.id);
  return failed
    ? { ok: false, message: `${failed} file${failed === 1 ? "" : "s"} couldn't be deleted. Try again.` }
    : { ok: true, message: "All made cards deleted. Press Make to make them again." };
}

/** The event's PDF cards that guests' named cards are made from (owner only), or an error. */
async function namedSources(slug: string): Promise<{ eventId: string; sources: string[] } | { error: string }> {
  const who = await manager(slug);
  if ("error" in who) return { error: who.error };
  const jobs = await namedCardJobs(who.host.event.id);
  return { eventId: who.host.event.id, sources: [...new Set(jobs.map((j) => j.source))] };
}

/** Upload links for the pictures of a PDF card's pages (1 to `count`). */
export async function cardPagesUploadStart(slug: string, source: string, count: number): Promise<{ ok: true; urls: string[] } | { ok: false; message: string }> {
  const r = await namedSources(slug);
  if ("error" in r) return { ok: false, message: r.error };
  if (!r.sources.includes(source) || cardTypeOf(source) !== "application/pdf") return { ok: false, message: "That card isn't in use." };
  if (!Number.isInteger(count) || count < 1 || count > 40) return { ok: false, message: "Unexpected number of pages." };
  return { ok: true, urls: await cardPagesUploadTargets(r.eventId, source, count) };
}

/** The page pictures are uploaded: check they arrived (pictures of cards no longer in use are deleted). */
export async function cardPagesUploadDone(slug: string, source: string): Promise<{ ok: boolean }> {
  const r = await namedSources(slug);
  if ("error" in r || !r.sources.includes(source)) return { ok: false };
  return { ok: await cardPagesStored(r.eventId, source, r.sources) };
}

/** The job for one household's card as it stands now; null if it changed since the list was made (made again next time). */
async function currentJob(slug: string, householdId: string, lang: string, fingerprint: string) {
  const who = await manager(slug);
  if ("error" in who) return { error: who.error };
  if (typeof householdId !== "string" || !/^[0-9a-f-]{36}$/i.test(householdId)) return { error: "Unknown household." };
  const job = (await namedCardJobs(who.host.event.id, householdId)).find((j) => j.lang === lang && j.fingerprint === fingerprint);
  return job ? { eventId: who.host.event.id, job } : { error: "changed" };
}

/** Step 1 for one made card: one-time links to upload it to: [named card, page 1 picture] (a picture card: just one). */
export async function namedCardUploadStart(
  slug: string,
  householdId: string,
  lang: string,
  fingerprint: string,
): Promise<{ ok: true; urls: string[] } | { ok: false; message: string }> {
  const r = await currentJob(slug, householdId, lang, fingerprint);
  if ("error" in r) return { ok: false, message: r.error ?? "" };
  return { ok: true, urls: await namedCardUploadTargets(r.job) };
}

/** Step 2: it is uploaded; check it arrived (older versions of it are deleted). */
export async function namedCardUploadDone(slug: string, householdId: string, lang: string, fingerprint: string): Promise<{ ok: boolean }> {
  const r = await currentJob(slug, householdId, lang, fingerprint);
  if ("error" in r) return { ok: false };
  return { ok: await namedCardStored(r.eventId, r.job) };
}

export type ZipList =
  | { ok: true; cards: { name: string; side: "bride" | "groom"; lang: "mr" | "en"; fileName: string; url: string }[] }
  | { ok: false; message: string };

/** Every guest's patrika that is made and up to date, with links for an hour, for one ZIP (owner only; owner, 5 Dec). */
export async function namedCardsForZip(slug: string): Promise<ZipList> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const cards = await namedCardDownloads(who.host.event.id);
  return { ok: true, cards: cards.map(({ name, side, lang, fileName, url }) => ({ name, side, lang, fileName, url })) };
}

/* ---------- Name on the invitation card ---------- */

/** Where the guest's name and place go on one card (owner only); null turns it off. */
export async function saveCardNameLayout(slug: string, side: string, lang: string, layout: unknown): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const l = cardLang(lang);
  const sd = cardSide(side);
  if (!l || !sd) return { ok: false, message: "Choose a side, and English or Marathi." };
  if (layout === null) {
    await setCardNameLayout(who.host.event.id, `${sd}-${l}`, null);
    return done("Turned off: guests get the plain card.");
  }
  const parsed = parseLayout(layout);
  if (!parsed) return { ok: false, message: "That placement is off the page. Undo your changes and try again." };
  if (!who.host.event.cards[sd][l]) return { ok: false, message: "Upload the card first." };
  await setCardNameLayout(who.host.event.id, `${sd}-${l}`, parsed);
  return done("Saved. Guests' card links now show their name and place.");
}

/** The event's Marathi place names, for the Marathi card's envelope (owner only). */
export async function savePlacesMr(slug: string, values: unknown): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  if (!values || typeof values !== "object") return { ok: false, message: "Nothing to save." };
  const out: Record<string, string> = {};
  for (const [en, mr] of Object.entries(values as Record<string, unknown>)) {
    const text = typeof mr === "string" ? mr.replace(/\s+/g, " ").trim() : "";
    if (!text) continue;
    if (text.length > 80 || en.length > 80) return { ok: false, message: `Keep "${en.slice(0, 40)}" to 80 characters.` };
    out[en] = text;
  }
  await setPlaceNamesMr(who.host.event.id, out);
  return done(`Saved ${Object.keys(out).length} place${Object.keys(out).length === 1 ? "" : "s"} in Marathi.`);
}
