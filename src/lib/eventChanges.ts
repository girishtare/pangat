import "server-only";
import { z } from "zod";
import { istInputToIso, isoToIstInput, isValidDate } from "./events";
import { hasFriends, letInEmail, type FriendAccess } from "./friends";
import { isFunctionIcon } from "./functionIcons";
import { normaliseMobile } from "./guestlist";
import type { HostContext } from "./host";
import { sendCardMail } from "./mail";
import { asksFor, CHOOSE_FOR, forMessage, isInviteFor, toOnePerson, type ForChange } from "./inviteFor";
import { guestLink, shortLink, whatsappLink } from "./outreach";
import { SIDE_IN_TEXT, sideName } from "./sides";
import { publicBaseUrl } from "./site";
import {
  addCoOwner,
  addFunction,
  changeTripDates,
  deleteAccountIfUnused,
  deleteFunction,
  functionUsage,
  hostTaskCount,
  listHosts,
  loadToTell,
  MAX_CO_OWNERS_PER_SIDE,
  removeHost,
  resendInvite,
  saveInviteFor,
  saveTripDetails,
  updateEvent,
  updateFunction,
  updateHost,
  type FunctionInput,
} from "./store/admin";
import { letIn, listMembers, putOut, saveAccess } from "./store/friends";
import { clearReply } from "./store/replies";
import { loadDashboard, loadHouseholdKeys } from "./store/supabase";
import { dateOf, MAX_PLAN, tripDates, tripDay, tripLength, tripRange } from "./trip";
import type { Side } from "./types";
import { dayMonth } from "./when";

// The owner's changes to an event itself: its details, functions or days,
// co-owners, what guests can see, clearing a reply. The one set of rules behind
// the website's Event settings and the Android app (src/app/api/app). Callers
// have already checked that `host` owns the event, and refresh their own pages.

export type Done = { ok: boolean; message: string };
const no = (message: string): Done => ({ ok: false, message });
const done = (message: string): Done => ({ ok: true, message });

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();

/** A function's form: what to save, or what is wrong. */
export function readFunction(fd: FormData): FunctionInput | string {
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

const isParty = (host: HostContext) => host.event.kind !== "wedding";
const oneFamily = (host: HostContext) => (isParty(host) ? "family" : "household");
const manyFamilies = (host: HostContext) => (isParty(host) ? "families" : "households");

/* ---------- Event details ---------- */

/** The form, checked: what to save, or what is wrong. */
export function readEvent(host: HostContext, fd: FormData): Parameters<typeof updateEvent>[1] | string {
  const nameEn = text(fd.get("nameEn"));
  const nameMr = text(fd.get("nameMr")) || null;
  const cutoffAt = istInputToIso(text(fd.get("cutoff")));
  const rates = z
    .object({ yes: z.coerce.number().int().min(0).max(100), pending: z.coerce.number().int().min(0).max(100) })
    .safeParse({ yes: fd.get("yesShowRate"), pending: fd.get("pendingShowRate") });
  if (!nameEn || nameEn.length > 120) return "Enter the event's name (up to 120 characters).";
  if (!cutoffAt) return "Choose when replies close.";
  // By India date: replies may close on the day of the last function, not after it.
  const lastDay = host.functions.map((f) => isoToIstInput(f.startsAt).slice(0, 10)).sort().at(-1);
  if (lastDay && isoToIstInput(cutoffAt).slice(0, 10) > lastDay) return "Replies must close before the event is over. Choose an earlier date.";
  if (!rates.success) return "Show rates must be whole percentages from 0 to 100.";
  const bride = normaliseMobile(text(fd.get("contactBride")));
  const groom = normaliseMobile(text(fd.get("contactGroom")));
  if (!bride.ok || !groom.ok) return "A contact number doesn't look like a phone number.";
  const dueOn = text(fd.get("catererDueOn")) || null;
  const finalOn = text(fd.get("catererFinalOn")) || null;
  if ((dueOn && !isValidDate(dueOn)) || (finalOn && !isValidDate(finalOn))) return "Choose valid caterer dates.";
  if (dueOn && finalOn && finalOn < dueOn) return "The caterer's last-change date can't be before the first-count date.";
  return {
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
    ...(host.event.kind !== "wedding" ? { askArrival: fd.get("askArrival") === "on" } : {}),
  };
}

export async function saveEvent(host: HostContext, fd: FormData): Promise<Done> {
  const event = readEvent(host, fd);
  if (typeof event === "string") return no(event);
  await updateEvent(host.event.id, event);
  return done(host.event.kind === "wedding" ? "Saved." : "Saved. Guests see any change on their link now.");
}

/* ---------- Functions ---------- */

export async function saveFunction(host: HostContext, functionId: string, fd: FormData): Promise<Done> {
  const fn = readFunction(fd);
  if (typeof fn === "string") return no(fn);
  const taken = iconTaken(host, fn.icon, functionId);
  if (taken) return no(taken);
  await updateFunction(host.event.id, functionId, fn);
  return done("Saved.");
}

export async function removeFunction(host: HostContext, functionId: string): Promise<Done> {
  const usage = await functionUsage(host.event.id, functionId);
  if (usage.replies > 0) {
    return {
      ok: false,
      message: `${usage.replies} ${usage.replies === 1 ? `${oneFamily(host)} has` : `${manyFamilies(host)} have`} already replied for this function, so it can't be deleted.`,
    };
  }
  await deleteFunction(host.event.id, functionId);
  return done("Deleted.");
}

export async function createFunction(host: HostContext, fd: FormData): Promise<Done> {
  const fn = readFunction(fd);
  if (typeof fn === "string") return no(fn);
  if (host.functions.length >= 15) return no("An event can have at most 15 functions.");
  const taken = iconTaken(host, fn.icon, null);
  if (taken) return no(taken);
  const invited = await addFunction(host.event.id, fn, fd.get("inviteAll") === "on");
  return done(`Added ${fn.nameEn}${invited ? ` and invited ${invited} ${invited === 1 ? oneFamily(host) : manyFamilies(host)}` : ""}.`);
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

/** `whatsapp`: a message to them, ready to send. */
export type Invited = Done & { whatsapp?: string | null };

export async function inviteHost(host: HostContext, fd: FormData): Promise<Invited> {
  const fields = readHostFields(fd, true);
  if (typeof fields === "string") return no(fields);
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(fd.get("email"));
  if (!email.success) return no("Enter their email address.");
  if (email.data === host.email.toLowerCase()) return no("You are the owner of this event already.");
  const { fullName, phone, side } = fields;

  const base = await publicBaseUrl();
  const signIn = `${base}/host`;
  const details = { eventName: host.event.name.en, invitedBy: await ownerName(host), siteUrl: base, ...(isParty(host) ? { roleLabel: "Co-owner" } : {}) };
  const r = await addCoOwner(host.event.id, email.data, side, fullName, phone, signIn, details);
  if (!r.ok) {
    const message = {
      owner: "That person is the event's owner.",
      already: "That person is a co-owner already. Open their details to change them.",
      limit: isParty(host)
        ? `This event already has ${MAX_CO_OWNERS_PER_SIDE} co-owners. Remove one first.`
        : side === null
          ? `A side already has ${MAX_CO_OWNERS_PER_SIDE} co-owners, and someone on both sides counts on each. Remove one first, or choose one side.`
          : `The ${SIDE_IN_TEXT[side]} already has ${MAX_CO_OWNERS_PER_SIDE} co-owners. Remove one first.`,
      rate_limited: "Too many invitations just now. Please try again in an hour.",
      invite_failed: "The invitation email couldn't be sent. Check the email address, or try again later.",
    }[r.error];
    return no(message);
  }

  const eventName = host.event.name.en;
  const whatsapp = whatsappLink(
    phone,
    `Hello ${fullName}, I've added you as a co-owner of ${eventName} on Pangat${isParty(host) ? "" : `, for ${sideWords(side)}`}. ` +
      (r.invited
        ? `Pangat has emailed ${email.data} a link to set a password. No email? Get a code at ${base}/sign-in, or use Google there, with the same address.`
        : `Sign in at ${signIn} with ${email.data}.`),
  );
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
    event: { name: eventName, role: isParty(host) ? "Co-owner" : roleLabelFor(side) },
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
export async function editHost(host: HostContext, userId: string, fd: FormData): Promise<Done> {
  const hosts = await listHosts(host.event.id);
  const target = hosts.find((h) => h.userId === userId);
  if (!target) return no("That person is no longer a host of this event.");
  const isOwner = target.role === "owner";
  const fields = readHostFields(fd, !isOwner);
  if (typeof fields === "string") return no(fields);
  const r = await updateHost(host.event.id, userId, isOwner ? { fullName: fields.fullName, phone: fields.phone } : fields);
  if (!r.ok) {
    return no(`That would put more than ${MAX_CO_OWNERS_PER_SIDE} co-owners on one side (someone on both sides counts on each).`);
  }
  return done("Saved.");
}

export async function dropHost(host: HostContext, userId: string): Promise<Done> {
  const hosts = await listHosts(host.event.id);
  const target = hosts.find((h) => h.userId === userId);
  if (!target) return no("That co-owner is no longer on this event.");
  if (target.role === "owner") return no("The owner can't be removed.");
  const tasks = await hostTaskCount(host.event.id, userId);
  if (tasks > 0) {
    return no(`${target.displayName} has ${tasks} task${tasks === 1 ? "" : "s"} on the To-do list. Give them to someone else first.`);
  }
  await removeHost(host.event.id, userId);

  // Tell them, then delete their account if nothing else needs it.
  const eventName = host.event.name.en;
  const mail = await sendCardMail(target.email, `You've been removed from ${eventName} on Pangat`, {
    badge: "Event access",
    heading: "You're no longer a co-owner",
    greeting: `Hi ${target.fullName ?? target.displayName},`,
    paragraphs: [
      `You are no longer a co-owner of ${eventName} on Pangat, so you can't open it any more.`,
      `If you think this is a mistake, please speak to the ${isParty(host) ? "host" : "family"}.`,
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
export async function resendHostInvite(host: HostContext, userId: string): Promise<Done> {
  const base = await publicBaseUrl();
  const r = await resendInvite(host.event.id, userId, `${base}/host`, {
    eventName: host.event.name.en,
    invitedBy: await ownerName(host),
    siteUrl: base,
    ...(isParty(host) ? { roleLabel: "Co-owner" } : {}),
  });
  if (!r.ok) {
    const message = {
      not_host: "That person is no longer a co-owner of this event.",
      signed_in: "They have signed in already, so they don't need a new link.",
      rate_limited: "Too many emails just now. Please try again in an hour.",
      invite_failed: "The email couldn't be sent. Please try again later.",
    }[r.error];
    return no(message);
  }
  return done(`Sent a fresh invitation link. If it doesn't arrive, they can get a code by email at ${base}/sign-in.`);
}


/* ---------- A trip's days ---------- */

const NOT_A_TRIP = "This event isn't a trip.";

interface TripPage {
  venue: string | null;
  mapUrl: string | null;
  catered: boolean;
  vegOnly: boolean;
}

/** Where and food, the same for every day. */
export function readTrip(fd: FormData): TripPage | string {
  const venue = text(fd.get("venue")) || null;
  const mapUrl = text(fd.get("mapUrl")) || null;
  const food = String(fd.get("food"));
  if (venue && venue.length > 200) return "The place is too long.";
  if (mapUrl && !/^https:\/\/\S{4,500}$/.test(mapUrl)) return "The map link must start with https://";
  if (!["both", "veg", "none"].includes(food)) return "Choose what food there is.";
  return { venue, mapUrl, catered: food !== "none", vegOnly: food === "veg" };
}

/** A line for each day, by the day's id; what is wrong with them, or null. */
export const planProblem = (plans: (string | null)[]): string | null => (plans.some((p) => (p ?? "").length > MAX_PLAN) ? `Keep the plan for a day to ${MAX_PLAN} characters.` : null);

/** Where, food and a line for each day. */
export async function saveTrip(host: HostContext, fd: FormData): Promise<Done> {
  if (host.event.kind !== "trip") return no(NOT_A_TRIP);
  const all = readTrip(fd);
  if (typeof all === "string") return no(all);
  const plans = host.functions.map((f) => ({ id: f.id, plan: text(fd.get(`plan_${f.id}`)) || null }));
  const problem = planProblem(plans.map((p) => p.plan));
  if (problem) return no(problem);
  await saveTripDetails(host.event.id, all, plans);
  return done("Saved. Guests see any change on their link now.");
}

/** What is wrong with a trip's new dates, or null. */
export function datesProblem(host: HostContext, first: string, last: string): string | null {
  if (host.event.kind !== "trip") return NOT_A_TRIP;
  const length = tripLength(first, last);
  if (!length?.ok) return length?.text ?? "Choose the first and the last day.";
  const closes = dateOf(host.event.cutoffAt);
  return closes > first ? `Replies close on ${dayMonth(closes)}, after the new first day. Change when replies close first.` : null;
}

export async function saveTripDates(host: HostContext, first: string, last: string): Promise<Done> {
  const problem = datesProblem(host, first, last);
  if (problem) return no(problem);
  const days = tripDates(first, last).map((d) => tripDay(d, host.event.secondLang));
  try {
    await changeTripDates(host.event.id, days);
  } catch (err) {
    console.error("saveTripDates failed", err);
    return no("Changing the dates failed. Nothing was changed. Please try again.");
  }
  return done(`The trip is now ${tripRange(days.map((d) => d.startsAt))}.`);
}

/* ---------- What guests can see, and who has signed in ---------- */

export const canHaveFriends = (host: HostContext) => hasFriends(host.event.kind);

export async function setAccess(host: HostContext, a: FriendAccess): Promise<Done> {
  await saveAccess(host.event.id, { signIn: a.signIn === true, list: a.list === true, costs: a.costs === true, add: a.add === true });
  return done("Saved.");
}

const ANSWERED = no("That was already answered.");

/** Someone signed in from a family's link, after the first: the owner's yes or no. */
export async function answerJoin({ event }: HostContext, memberId: string, yes: boolean): Promise<Done> {
  const m = (await listMembers(event.id)).find((x) => x.id === memberId && x.status === "asking");
  if (!m) return ANSWERED;
  if (!yes) return (await putOut(event.id, m.id, "asking")) ? done(`${m.name} was turned down.`) : ANSWERED;
  const r = await letIn(event.id, m.id);
  if (r === "full") return no(`Two people are already in for ${m.householdName}. Remove one first.`);
  if (r === null) return ANSWERED;
  const mail = await sendCardMail(m.email, `You can see ${event.name.en} now`, letInEmail({ name: m.name, event: event.name.en, family: m.householdName, url: `${await publicBaseUrl()}/e/${event.slug}` }));
  return done(`${m.name} is in, for ${m.householdName}.${mail === "sent" ? " We’ve emailed them." : " Tell them, as the email didn’t go."}`);
}

export async function removeFriend({ event }: HostContext, memberId: string): Promise<Done> {
  const m = (await listMembers(event.id)).find((x) => x.id === memberId && x.status === "in");
  if (!m || !(await putOut(event.id, m.id, "in"))) return no("They were already removed.");
  return done(`${m.name} can’t see this event any more.`);
}

/* ---------- Clearing a reply ---------- */

/** The household goes back to waiting and can reply again with the same link. */
export async function clearAReply(host: HostContext, householdId: string): Promise<Done> {
  const gone = no(`That ${oneFamily(host)} isn't on this event.`);
  if (!z.uuid().safeParse(householdId).success) return gone;
  let result: Awaited<ReturnType<typeof clearReply>>;
  try {
    result = await clearReply(host.event.id, householdId);
  } catch (e) {
    console.error(e);
    return no("Couldn't clear that reply. Please try again.");
  }
  if (!result) return gone;
  return done(result.removed === 0 ? `${result.name} had no reply to clear.` : `Cleared ${result.name}'s reply. They are back to waiting and can reply again.`);
}

/* ---------- Who each invitation is for (owner, 1 Jan 2027) ---------- */

/** What the change would do to the replies so far; null when nobody's is touched. */
export async function inviteForPreview(host: HostContext, to: string): Promise<{ ok: true; change: ForChange | null } | { ok: false; message: string }> {
  if (!asksFor(host.event.kind)) return { ok: false, message: "This kind of event doesn't ask that." };
  if (!isInviteFor(to)) return { ok: false, message: CHOOSE_FOR };
  // Never chosen counts as the whole family already.
  if ((host.event.inviteFor ?? "family") === to) return { ok: true, change: null };
  const [data, keys] = await Promise.all([loadDashboard(host.client, host.event.slug), loadHouseholdKeys(host.event.id)]);
  if (!data) return { ok: false, message: "Couldn't read the replies. Please try again." };
  return {
    ok: true,
    change: toOnePerson({
      kind: host.event.kind,
      functions: data.functions.map((f) => ({ ...f, name: f.name.en })),
      facts: data.facts,
      names: new Map(keys.map((k) => [k.id, k.nameEn])),
      rates: { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate },
    }),
  };
}

export async function changeInviteFor(host: HostContext, to: string): Promise<Done> {
  const before = await inviteForPreview(host, to);
  if (!before.ok) return no(before.message);
  if (!isInviteFor(to)) return no(CHOOSE_FOR);
  await saveInviteFor(host.event.id, to, host.userId);
  if (host.event.inviteFor === null && to === "family") return done("Saved. Guests now see that their family is invited too.");
  return done(before.change ? "Saved. Guests see it on their link now." : "Saved. Nobody has replied yet, so nothing else changes.");
}

/** Those a change touched who haven't answered since, each with the message to send. */
export async function peopleToTell(host: HostContext): Promise<{ id: string; name: string; said: number; href: string | null }[]> {
  const to = host.event.inviteFor;
  if (!to) return [];
  const [rows, base] = await Promise.all([loadToTell(host.event.id), publicBaseUrl()]);
  return rows.map((h) => ({
    id: h.id,
    name: h.name,
    said: h.said,
    href: whatsappLink(h.mobile, forMessage({ name: h.name, event: host.event.name.en, to, link: h.linkCode ? shortLink(base, h.linkCode) : guestLink(base, h.token, "link") })),
  }));
}
