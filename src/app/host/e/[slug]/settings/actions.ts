"use server";

import { revalidatePath } from "next/cache";
import { isFunctionIcon } from "@/lib/functionIcons";
import { z } from "zod";
import { istInputToIso, isoToIstInput, isValidDate } from "@/lib/events";
import { normaliseMobile } from "@/lib/guestlist";
import { hostGate, type HostContext } from "@/lib/host";
import { sendCardMail } from "@/lib/mail";
import { cardTypeOf, parseLayout, type NameLayout } from "@/lib/cardName";
import { whatsappLink } from "@/lib/outreach";
import { publicBaseUrl } from "@/lib/site";
import type { Side } from "@/lib/types";
import {
  addFunction,
  addCoOwner,
  CARD_MAX_BYTES, CARD_TYPES,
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
  deleteAccountIfUnused,
  deleteNamedCards,
  deleteEvent,
  deleteFunction,
  functionUsage,
  hostTaskCount,
  listHosts,
  MAX_CO_OWNERS_PER_SIDE,
  removeHost,
  resendInvite,
  setCard,
  setCardNameLayout,
  setPlaceNamesMr,
  updateEvent,
  updateHost,
  updateFunction,
  type FunctionInput,
} from "@/lib/store/admin";
import { SIDE_IN_TEXT, sideName } from "@/lib/sides";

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

function readFunction(fd: FormData): FunctionInput | string {
  const nameEn = text(fd.get("nameEn"));
  const nameMr = text(fd.get("nameMr")) || null;
  const startsAt = istInputToIso(text(fd.get("startsAt")));
  const venue = text(fd.get("venue")) || null;
  const mapUrl = text(fd.get("mapUrl")) || null;
  if (!nameEn || nameEn.length > 60) return "Enter the function's name (up to 60 characters).";
  if (nameMr && nameMr.length > 60) return "The name in the second language is too long (up to 60 characters).";
  if (!startsAt) return "Choose the date and time.";
  if (venue && venue.length > 200) return "The venue is too long.";
  if (mapUrl && !/^https:\/\/\S{4,500}$/.test(mapUrl)) return "The map link must start with https://";
  // Food: "none", "veg" (vegetarian only) or "both" (veg and non-veg).
  const food = String(fd.get("food") ?? "both");
  if (!["none", "veg", "both"].includes(food)) return "Choose what food is served.";
  // Icon: one of the fixed list, or none picked (a new function then gets one from its name).
  const iconRaw = String(fd.get("icon") ?? "");
  if (iconRaw && !isFunctionIcon(iconRaw)) return "Choose an icon from the list.";
  return { nameEn, nameMr, startsAt, venue, mapUrl, catered: food !== "none", vegOnly: food === "veg", icon: iconRaw || null };
}

/** No two functions of one event share an icon (owner, 14 Nov). */
function iconTaken(host: HostContext, icon: string | null | undefined, self: string | null): string | null {
  if (!icon) return null;
  const other = host.functions.find((f) => f.icon === icon && f.id !== self);
  return other ? `${other.name.en} already uses that icon. Pick another.` : null;
}

/** A trip's functions are its days: they change under "When and where" (tripActions.ts). */
async function functionManager(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const who = await manager(slug);
  return "host" in who && who.host.event.kind === "trip" ? { error: "A trip's days change under When and where." } : who;
}

const isParty = (host: HostContext) => host.event.kind !== "wedding";
const oneFamily = (host: HostContext) => (isParty(host) ? "family" : "household");
const manyFamilies = (host: HostContext) => (isParty(host) ? "families" : "households");

/* ---------- Event details ---------- */

export async function saveEvent(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const nameEn = text(fd.get("nameEn"));
  const nameMr = text(fd.get("nameMr")) || null;
  const cutoffAt = istInputToIso(text(fd.get("cutoff")));
  const rates = z
    .object({ yes: z.coerce.number().int().min(0).max(100), pending: z.coerce.number().int().min(0).max(100) })
    .safeParse({ yes: fd.get("yesShowRate"), pending: fd.get("pendingShowRate") });
  if (!nameEn || nameEn.length > 120) return { ok: false, message: "Enter the event's name (up to 120 characters)." };
  if (!cutoffAt) return { ok: false, message: "Choose when replies close." };
  // By India date: replies may close on the day of the last function, not after it.
  const lastDay = who.host.functions.map((f) => isoToIstInput(f.startsAt).slice(0, 10)).sort().at(-1);
  if (lastDay && isoToIstInput(cutoffAt).slice(0, 10) > lastDay) return { ok: false, message: "Replies must close before the event is over. Choose an earlier date." };
  if (!rates.success) return { ok: false, message: "Show rates must be whole percentages from 0 to 100." };
  const bride = normaliseMobile(text(fd.get("contactBride")));
  const groom = normaliseMobile(text(fd.get("contactGroom")));
  if (!bride.ok || !groom.ok) return { ok: false, message: "A contact number doesn't look like a phone number." };
  const dueOn = text(fd.get("catererDueOn")) || null;
  const finalOn = text(fd.get("catererFinalOn")) || null;
  if ((dueOn && !isValidDate(dueOn)) || (finalOn && !isValidDate(finalOn))) return { ok: false, message: "Choose valid caterer dates." };
  if (dueOn && finalOn && finalOn < dueOn) return { ok: false, message: "The caterer's last-change date can't be before the first-count date." };
  await updateEvent(who.host.event.id, {
    nameEn,
    nameMr,
    cutoffAt,
    yesShowRate: rates.data.yes / 100,
    pendingShowRate: rates.data.pending / 100,
    contactBride: bride.value,
    contactGroom: groom.value,
    catererDueOn: dueOn,
    catererFinalOn: finalOn,
    // Only the party form has the question; its missing fields (groom's contact, caterer dates) save as empty.
    ...(who.host.event.kind !== "wedding" ? { askArrival: fd.get("askArrival") === "on" } : {}),
  });
  return done(who.host.event.kind === "wedding" ? "Saved." : "Saved. Guests see any change on their link now.");
}

/* ---------- Functions ---------- */

export async function saveFunction(slug: string, functionId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await functionManager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const fn = readFunction(fd);
  if (typeof fn === "string") return { ok: false, message: fn };
  const taken = iconTaken(who.host, fn.icon, functionId);
  if (taken) return { ok: false, message: taken };
  await updateFunction(who.host.event.id, functionId, fn);
  return done("Saved.");
}

export async function removeFunction(slug: string, functionId: string, _prev: FormState): Promise<FormState> {
  const who = await functionManager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const usage = await functionUsage(who.host.event.id, functionId);
  if (usage.replies > 0) {
    return {
      ok: false,
      message: `${usage.replies} ${usage.replies === 1 ? `${oneFamily(who.host)} has` : `${manyFamilies(who.host)} have`} already replied for this function, so it can't be deleted.`,
    };
  }
  await deleteFunction(who.host.event.id, functionId);
  return done("Deleted.");
}

export async function createFunction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await functionManager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const fn = readFunction(fd);
  if (typeof fn === "string") return { ok: false, message: fn };
  if (who.host.functions.length >= 15) return { ok: false, message: "An event can have at most 15 functions." };
  const taken = iconTaken(who.host, fn.icon, null);
  if (taken) return { ok: false, message: taken };
  const invited = await addFunction(who.host.event.id, fn, fd.get("inviteAll") === "on");
  return done(`Added ${fn.nameEn}${invited ? ` and invited ${invited} ${invited === 1 ? oneFamily(who.host) : manyFamilies(who.host)}` : ""}.`);
}

/* ---------- Hosts ---------- */

/** The name invitations go out under: the signed-in owner's name, else their email. */
async function ownerName(host: HostContext): Promise<string> {
  const me = (await listHosts(host.event.id)).find((h) => h.userId === host.userId);
  return me?.displayName ?? host.email;
}

/** "both" is stored as side null: the co-owner covers both sides. */
const sideField = z.enum(["both", "bride", "groom"]).transform((v) => (v === "both" ? null : v));
const roleLabelFor = (side: Side | null) => `Co-owner · ${sideName(side)}`;
const sideWords = (side: Side | null) => (side === "bride" ? "the bride's side" : side === "groom" ? "the groom's side" : "both sides");

/** Name, mobile (and for a co-owner, side): all required. */
function readHostFields(fd: FormData, withSide: boolean): { fullName: string; phone: string; side: Side | null } | string {
  const fullName = text(fd.get("fullName"));
  if (!fullName) return "Enter their full name.";
  if (fullName.length > 120) return "That name is too long.";
  const mobile = normaliseMobile(text(fd.get("phone")));
  if (!mobile.ok) return "That mobile number doesn't look right. Check the country and the number.";
  if (!mobile.value) return "Enter their mobile number.";
  if (!withSide) return { fullName, phone: mobile.value, side: null };
  const side = sideField.safeParse(fd.get("side"));
  if (!side.success) return "Choose a side: both, the bride's or the groom's.";
  return { fullName, phone: mobile.value, side: side.data };
}

export type InviteState = (NonNullable<FormState> & { whatsapp?: string | null }) | null;

export async function inviteHost(slug: string, _prev: InviteState, fd: FormData): Promise<InviteState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const fields = readHostFields(fd, true);
  if (typeof fields === "string") return { ok: false, message: fields };
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(fd.get("email"));
  if (!email.success) return { ok: false, message: "Enter their email address." };
  if (email.data === who.host.email.toLowerCase()) return { ok: false, message: "You are the owner of this event already." };
  const { fullName, phone, side } = fields;

  const base = await publicBaseUrl();
  const signIn = `${base}/host`;
  const details = { eventName: who.host.event.name.en, invitedBy: await ownerName(who.host), siteUrl: base, ...(isParty(who.host) ? { roleLabel: "Co-owner" } : {}) };
  const r = await addCoOwner(who.host.event.id, email.data, side, fullName, phone, signIn, details);
  if (!r.ok) {
    const message = {
      owner: "That person is the event's owner.",
      already: "That person is a co-owner already. Use the pencil next to their name to change their details.",
      limit: isParty(who.host)
        ? `This event already has ${MAX_CO_OWNERS_PER_SIDE} co-owners. Remove one first.`
        : side === null
          ? `A side already has ${MAX_CO_OWNERS_PER_SIDE} co-owners, and someone on both sides counts on each. Remove one first, or choose one side.`
          : `The ${SIDE_IN_TEXT[side]} already has ${MAX_CO_OWNERS_PER_SIDE} co-owners. Remove one first.`,
      rate_limited: "Too many invitations just now. Please try again in an hour.",
      invite_failed: "The invitation email couldn't be sent. Check the email address, or try again later.",
    }[r.error];
    return { ok: false, message };
  }

  const eventName = who.host.event.name.en;
  const whatsapp = whatsappLink(
    phone,
    `Hello ${fullName}, I've added you as a co-owner of ${eventName} on Pangat${isParty(who.host) ? "" : `, for ${sideWords(side)}`}. ` +
      (r.invited
        ? `Pangat has emailed ${email.data} a link to set a password. No email? Get a code at ${base}/sign-in, or use Google there, with the same address.`
        : `Sign in at ${signIn} with ${email.data}.`),
  );
  revalidatePath("/host", "layout");
  if (r.invited) {
    return {
      ok: true,
      whatsapp,
      message: `Invited ${fullName}. Pangat has emailed ${email.data} a link to set a password (check Spam or Promotions if it doesn't arrive). They can also sign in with Google or a code by email at ${base}/sign-in, using this address.`,
    };
  }
  // They already have an account, so Supabase sends nothing: we send a note ourselves.
  const mail = await sendCardMail(email.data, `You've been added to ${eventName} on Pangat`, {
    badge: "Co-owner",
    heading: "You've been added to an event",
    greeting: `Hi ${fullName},`,
    paragraphs: [
      `${details.invitedBy} has made you a co-owner of ${eventName} on Pangat.`,
      "You already have a Pangat account, so there's nothing to set up: sign in and the event is there.",
    ],
    event: { name: eventName, role: isParty(who.host) ? "Co-owner" : roleLabelFor(side) },
    button: { label: "Open Pangat", url: signIn },
    afterButton: `Sign in with ${email.data}, by password or with Google.`,
    footnote: `If you weren't expecting this, check with ${details.invitedBy}.`,
    siteUrl: base,
  });
  const note =
    mail === "sent"
      ? `We've emailed ${email.data} to let them know.`
      : mail === "not_set_up"
        ? "Pangat's own email isn't set up yet, so no email went out: let them know on WhatsApp."
        : "The email to let them know couldn't be sent: let them know on WhatsApp.";
  return { ok: true, whatsapp, message: `Added ${fullName}. They already have a Pangat account and will see this event when they sign in. ${note}` };
}

/** Edit a host: name and mobile; a co-owner's side too. */
export async function editHost(slug: string, userId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const hosts = await listHosts(who.host.event.id);
  const target = hosts.find((h) => h.userId === userId);
  if (!target) return { ok: false, message: "That person is no longer a host of this event." };
  const isOwner = target.role === "owner";
  const fields = readHostFields(fd, !isOwner);
  if (typeof fields === "string") return { ok: false, message: fields };
  const r = await updateHost(who.host.event.id, userId, isOwner ? { fullName: fields.fullName, phone: fields.phone } : fields);
  if (!r.ok) {
    return { ok: false, message: `That would put more than ${MAX_CO_OWNERS_PER_SIDE} co-owners on one side (someone on both sides counts on each).` };
  }
  revalidatePath(`/host/e/${slug}/todo`);
  return done("Saved.");
}

export async function dropHost(slug: string, userId: string, _prev: FormState): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const hosts = await listHosts(who.host.event.id);
  const target = hosts.find((h) => h.userId === userId);
  if (!target) return { ok: false, message: "That co-owner is no longer on this event." };
  if (target.role === "owner") return { ok: false, message: "The owner can't be removed." };
  const tasks = await hostTaskCount(who.host.event.id, userId);
  if (tasks > 0) {
    return { ok: false, message: `${target.displayName} has ${tasks} task${tasks === 1 ? "" : "s"} on the To-do list. Give them to someone else first.` };
  }
  await removeHost(who.host.event.id, userId);

  // Tell them, then delete their account if nothing else needs it.
  const eventName = who.host.event.name.en;
  const mail = await sendCardMail(target.email, `You've been removed from ${eventName} on Pangat`, {
    badge: "Event access",
    heading: "You're no longer a co-owner",
    greeting: `Hi ${target.fullName ?? target.displayName},`,
    paragraphs: [
      `You are no longer a co-owner of ${eventName} on Pangat, so you can't open it any more.`,
      `If you think this is a mistake, please speak to the ${isParty(who.host) ? "host" : "family"}.`,
    ],
    footnote: "Thank you for helping.",
    siteUrl: await publicBaseUrl(),
  });
  const account = await deleteAccountIfUnused(userId);
  const told =
    mail === "sent"
      ? `We've emailed ${target.email} to let them know.`
      : mail === "not_set_up"
        ? "No email went out: Pangat's own email isn't set up yet (SMTP_USER and SMTP_PASS in Vercel)."
        : "The email to let them know couldn't be sent.";
  const kept = {
    deleted: "Their Pangat account is deleted.",
    other_events: "Their Pangat account stays: they are a host of another event.",
    has_records:
      "Their Pangat account stays, with no access to anything: it is linked to work they recorded (WhatsApp sends, effort log, tasks or caterer numbers), which the pilot review needs.",
  }[account];
  return done(`Removed ${target.displayName}. ${told} ${kept}`);
}

/** A fresh invitation link for a co-owner who has never signed in. */
export async function resendHostInvite(slug: string, userId: string, _prev: FormState): Promise<FormState> {
  const who = await manager(slug);
  if ("error" in who) return { ok: false, message: who.error };
  const base = await publicBaseUrl();
  const r = await resendInvite(who.host.event.id, userId, `${base}/host`, {
    eventName: who.host.event.name.en,
    invitedBy: await ownerName(who.host),
    siteUrl: base,
    ...(isParty(who.host) ? { roleLabel: "Co-owner" } : {}),
  });
  if (!r.ok) {
    const message = {
      not_host: "That person is no longer a co-owner of this event.",
      signed_in: "They have signed in already, so they don't need a new link.",
      rate_limited: "Too many emails just now. Please try again in an hour.",
      invite_failed: "The email couldn't be sent. Please try again later.",
    }[r.error];
    return { ok: false, message };
  }
  return done(`Sent a fresh invitation link. If it doesn't arrive, they can get a code by email at ${base}/sign-in.`);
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
