import "server-only";
import type { AppEventChange, AppEventForm, AppFunctionForm, AppSettings, AppTripForm } from "./appApi";
import { EVENT_LABEL, eventForm, FUNCTION_LABEL, functionForm, mergeEdit, seenOf, TRIP_LABEL, tripForm } from "./appForms";
import * as changes from "./eventChanges";
import { isoToIstInput } from "./events";
import { householdFor } from "./guestChanges";
import type { HostContext } from "./host";
import { deleteEvent, listHosts, MAX_CO_OWNERS_PER_SIDE, saveTripDetails, updateEvent, updateFunction } from "./store/admin";
import { listMembers, loadAccess } from "./store/friends";
import { dateOf } from "./trip";
import { dayMonth } from "./when";

// Event settings in the app: what it shows, and its changes. The rules are the
// website's (eventChanges.ts); what is added here is for a phone: it may show
// an old page, and a try whose answer got lost is sent again.

const isTrip = (host: HostContext) => host.event.kind === "trip";

/** The owner's only; weddings are set up on the website for now. */
export const canSetUp = (host: HostContext) => host.canManage && host.event.kind !== "wedding";

export async function loadSettings(host: HostContext): Promise<AppSettings | undefined> {
  if (!canSetUp(host)) return undefined;
  const { event, functions } = host;
  const [hosts, access, members] = await Promise.all([listHosts(event.id), ...(changes.canHaveFriends(host) ? ([loadAccess(event.id), listMembers(event.id)] as const) : ([null, null] as const))]);
  return {
    event: eventForm(event),
    functions: isTrip(host) ? [] : functions.map((f) => ({ id: f.id, form: functionForm(f) })),
    trip: isTrip(host) && functions.length ? tripForm(functions) : null,
    hosts: hosts.map((h) => ({
      id: h.userId,
      name: h.displayName === h.email ? "" : h.displayName,
      email: h.email,
      mobile: h.phone ?? "",
      owner: h.role === "owner",
      you: h.userId === host.userId,
      joined: h.confirmed,
      lastSignIn: h.lastSignInAt,
    })),
    maxCoOwners: MAX_CO_OWNERS_PER_SIDE,
    friends: access && members && { access, members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, familyId: m.householdId, asking: m.status === "asking" })) },
  };
}

/** `changed`: what the phone showed is out of date. */
export type Settled = changes.Done & { changed?: true; link?: string };
const no = (message: string): Settled => ({ ok: false, message });
const old = (message: string): Settled => ({ ok: false, message, changed: true });
const fine = (message = ""): Settled => ({ ok: true, message });

const filled = (values: Record<string, string>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};
const fnFields = (f: AppFunctionForm) => filled({ nameEn: f.name, nameMr: f.nameMr, startsAt: `${f.date}T${f.time}`, venue: f.venue, mapUrl: f.map, food: f.food });

export async function changeEvent(host: HostContext, c: AppEventChange): Promise<Settled> {
  if (!canSetUp(host)) return no(host.canManage ? "Weddings are changed on the website for now." : "Only the event’s owner can change this.");
  const { event } = host;
  switch (c.do) {
    case "event":
      return saveAll(host, c);
    case "fn-add": {
      if (isTrip(host)) return no("A trip’s days change with its dates.");
      // The same function twice at the same time is the same try sent twice.
      const twin = host.functions.some((f) => f.name.en === c.now.name.trim() && isoToIstInput(f.startsAt) === `${c.now.date}T${c.now.time}`);
      if (twin) return fine(`Added ${c.now.name.trim()}.`);
      const fd = fnFields(c.now);
      if (c.inviteAll) fd.set("inviteAll", "on");
      return changes.createFunction(host, fd);
    }
    case "fn-delete":
      if (isTrip(host)) return no("A trip’s days change with its dates.");
      if (!host.functions.some((f) => f.id === c.id)) return fine("Deleted.");
      if (host.functions.length === 1) return no("An event needs at least one function.");
      return changes.removeFunction(host, c.id);
    case "host-add": {
      const email = c.email.trim().toLowerCase();
      if (c.again && (await listHosts(event.id)).some((h) => h.email.toLowerCase() === email)) return fine(`Invited ${c.name.trim()}.`);
      const r = await changes.inviteHost(host, filled({ fullName: c.name, email: c.email, phone: c.mobile, side: "both" }));
      return { ok: r.ok, message: r.message, ...(r.whatsapp && { link: r.whatsapp }) };
    }
    case "host-edit": {
      const h = (await listHosts(event.id)).find((x) => x.userId === c.id);
      if (!h) return old("That person is no longer a co-owner.");
      const { form, clash } = mergeEdit({ name: "name", mobile: "mobile" }, c, { name: h.displayName === h.email ? "" : h.displayName, mobile: h.phone ?? "" });
      if (clash.length) return old(clashed(clash));
      return changes.editHost(host, c.id, filled({ fullName: form.name, phone: form.mobile, side: h.side ?? "both" }));
    }
    case "host-remove":
      if (!(await listHosts(event.id)).some((h) => h.userId === c.id)) return fine("They were already removed.");
      return changes.dropHost(host, c.id);
    case "host-resend":
      return refresh(await changes.resendHostInvite(host, c.id));
    case "access":
      if (!changes.canHaveFriends(host)) return no("Guests don’t sign in to this kind of event.");
      return changes.setAccess(host, { ...(await loadAccess(event.id)), [c.key]: c.on });
    case "join":
      return refresh(await changes.answerJoin(host, c.id, c.yes));
    case "friend-remove":
      return refresh(await changes.removeFriend(host, c.id));
    case "clear-reply": {
      const hh = await householdFor(host, c.id);
      if (!hh) return old("That family isn’t on your list any more.");
      if (!hh.responses.length) return fine(`${hh.nameEn} had no reply to clear.`);
      const now = seenOf(hh.responses);
      if (Object.keys(now).length !== Object.keys(c.seen).length || Object.keys(now).some((k) => now[k] !== c.seen[k])) return old(`${hh.nameEn} replied again a moment ago, so nothing was cleared. Look at the new reply first.`);
      return changes.clearAReply(host, c.id);
    }
    case "delete-event":
      await deleteEvent(event.id);
      return fine("Deleted.");
  }
}

const refresh = (r: changes.Done): Settled => (r.ok ? r : { ...r, changed: true });
const clashed = (what: string[]) => `Someone else has changed the ${what.join(" and the ")} since you opened this. Nothing was saved.`;

/** One form may hold the event's name and its one function, or its name and a trip: all of it is checked before any is saved. */
async function saveAll(host: HostContext, c: Extract<AppEventChange, { do: "event" }>): Promise<Settled> {
  const { event } = host;
  const fn = c.fn && host.functions.find((f) => f.id === c.fn!.id);
  if (c.fn && (!fn || isTrip(host))) return old("That isn’t part of the event any more. Nothing was saved.");
  if (c.trip && (!isTrip(host) || !host.functions.length)) return old("This event isn’t a trip.");

  const e = c.event && mergeEdit<AppEventForm>(EVENT_LABEL, c.event, eventForm(event));
  const f = c.fn && fn && mergeEdit<AppFunctionForm>(FUNCTION_LABEL, c.fn, functionForm(fn));
  const t = c.trip && mergeEdit<AppTripForm>(TRIP_LABEL, c.trip, tripForm(host.functions));
  const clash = [e, f, t].flatMap((x) => x?.clash ?? []);
  if (clash.length) return old(clashed(clash));

  const closes = e?.form.closes ?? dateOf(event.cutoffAt);
  const newFn = f && changes.readFunction(fnFields(f.form));
  if (typeof newFn === "string") return no(newFn);
  // As it will be, so that replies can't be left open after the event.
  const after: HostContext = newFn ? { ...host, functions: host.functions.map((x) => (x.id === c.fn!.id ? { ...x, startsAt: newFn.startsAt } : x)) } : host;
  if (newFn && dateOf(newFn.startsAt) !== dateOf(fn!.startsAt) && closes > after.functions.map((x) => dateOf(x.startsAt)).sort().at(-1)!) {
    return no(`Replies close on ${dayMonth(closes)}, after the new date. Change that first, under Replies and questions.`);
  }

  const newTrip = t && changes.readTrip(filled({ venue: t.form.venue, mapUrl: t.form.map, food: t.form.food }));
  if (typeof newTrip === "string") return no(newTrip);
  const plans = new Map(Object.entries(t?.form.plans ?? {}).map(([day, plan]) => [day, plan.replace(/\s+/g, " ").trim() || null]));
  const moved = !!t && (t.form.first !== dateOf(host.functions[0].startsAt) || t.form.last !== dateOf(host.functions.at(-1)!.startsAt));
  const wrong = (t && changes.planProblem([...plans.values()])) || (moved && changes.datesProblem(host, t.form.first, t.form.last));
  if (wrong) return no(wrong);

  const newEvent =
    e &&
    changes.readEvent(
      after,
      filled({
        nameEn: e.form.name,
        nameMr: e.form.nameMr,
        cutoff: `${e.form.closes}T${isoToIstInput(event.cutoffAt).slice(11)}`,
        contactBride: e.form.contact,
        yesShowRate: e.form.yes,
        pendingShowRate: e.form.pending,
        askArrival: e.form.askArrival ? "on" : "",
      }),
    );
  if (typeof newEvent === "string") return no(newEvent);

  // The dates first: they can still fail, and then nothing has changed.
  if (moved) {
    const r = await changes.saveTripDates(host, t.form.first, t.form.last);
    if (!r.ok) return r;
  }
  if (newTrip) {
    const days = moved ? await daysNow(host) : host.functions;
    await saveTripDetails(event.id, newTrip, days.map((d) => ({ id: d.id, plan: plans.get(dateOf(d.startsAt)) ?? null })));
  }
  if (newFn) await updateFunction(event.id, c.fn!.id, newFn);
  if (newEvent) await updateEvent(event.id, newEvent);
  return fine("Saved. Guests see any change on their link now.");
}

/** A trip's days after its dates changed: new ones have ids of their own. */
async function daysNow(host: HostContext): Promise<{ id: string; startsAt: string }[]> {
  const { data, error } = await host.client.from("functions").select("id, starts_at").eq("event_id", host.event.id);
  if (error) throw new Error(`days lookup failed: ${error.message}`);
  return data.map((d) => ({ id: d.id as string, startsAt: d.starts_at as string }));
}
