import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AppChange, AppChanged, AppEventChange, AppFamilyForm } from "@/lib/appApi";
import { friendCost, hostCost } from "@/lib/appCosts";
import { appEvent, canEdit } from "@/lib/appEvent";
import { familyForm, mergeForm } from "@/lib/appForms";
import { changeEvent } from "@/lib/appSettings";
import { answer, asUser, refuse } from "@/lib/appRoute";
import { addFamily, householdFor, recordAnswers, removeFamily, saveDetails, type Done } from "@/lib/guestChanges";
import { refused, type Outcome } from "@/lib/costChanges";
import { friendOf } from "@/lib/guest";
import { hostOf, type HostContext, type SignedIn } from "@/lib/host";
import { NEW_HOST } from "@/lib/sharedExpenses";
import { getStore } from "@/lib/store";
import { saveRepliesIfSame, settleChange } from "@/lib/store/supabase";
import { answersSchema, normalise } from "@/lib/validate";

export { OPTIONS } from "@/lib/appRoute";

const id = z.uuid();
const line = z.string().max(1000);
const seen = z.record(z.string(), z.string().max(60));
const form = z.object({ name: line, nameMr: line, mobile: line, email: line, place: line, lang: z.enum(["both", "en", "mr"]), count: line, notes: line, groupId: line, functionIds: z.array(id).max(20) });
/** Someone in the book; the host's stand-in has no id of its own until the first save. */
const person = z.union([id, z.literal(NEW_HOST)]);
const count = z.int().min(0);
const again = z.boolean().optional();
const who = z.array(person).max(1000);
const typed = z.record(person, line);
const mobile = z.object({ name: line, mobile: line });
const food = z.enum(["both", "veg", "none"]);
const event = z.object({ name: line, nameMr: line, closes: line, contact: line, askArrival: z.boolean(), yes: line, pending: line });
const fn = z.object({ name: line, nameMr: line, date: line, time: line, venue: line, map: line, food });
const trip = z.object({ first: line, last: line, venue: line, map: line, food, plans: z.record(z.string().max(10), line) });
const edit = <T extends z.ZodObject>(of: T) => z.object({ was: of.partial(), now: of.partial() });
const sharing = { size: count, nonveg: count, sharing: z.boolean() };
const change = z.discriminatedUnion("do", [
  z.object({ do: z.literal("reply"), answers: answersSchema, seen }),
  z.object({ do: z.literal("reply-for"), id, answers: answersSchema, seen }),
  z.object({ do: z.literal("add"), now: form }),
  z.object({ do: z.literal("edit"), id, was: form, now: form }),
  z.object({ do: z.literal("delete"), id }),
  z.object({ do: z.literal("event"), event: edit(event).optional(), fn: edit(fn).extend({ id }).optional(), trip: edit(trip).optional() }),
  z.object({ do: z.literal("fn-add"), now: fn, inviteAll: z.boolean() }),
  z.object({ do: z.literal("fn-delete"), id }),
  z.object({ do: z.literal("host-add"), ...mobile.shape, email: line, again }),
  z.object({ do: z.literal("host-edit"), id, was: mobile, now: mobile }),
  z.object({ do: z.literal("host-remove"), id }),
  z.object({ do: z.literal("host-resend"), id }),
  z.object({ do: z.literal("access"), key: z.enum(["signIn", "list", "costs", "add"]), on: z.boolean() }),
  z.object({ do: z.literal("join"), id, yes: z.boolean() }),
  z.object({ do: z.literal("friend-remove"), id }),
  z.object({ do: z.literal("clear-reply"), id, seen }),
  z.object({ do: z.literal("delete-event") }),
  z.object({
    do: z.literal("cost"),
    splitting: z.boolean(),
    again,
    cost: z.object({
      id: id.nullable(), version: count, title: line, split: line, dueDate: line, vendor: line, functionId: line, category: line, notes: line,
      pricing: z.object({ price: line, discount: line, discountKind: line, gst: line, gstOther: line, gstMode: line }),
      payments: z.array(z.object({ by: person, amount: line, paidOn: line, method: line })).max(100),
      who, heads: z.record(person, count), set: typed, exact: typed,
    }),
  }),
  z.object({ do: z.literal("cost-delete"), id, version: count }),
  z.object({
    do: z.literal("sharers"),
    start: z.boolean(),
    shareOld: z.boolean(),
    rows: z.array(z.object({ id: person.optional(), householdId: id.optional(), name: line.optional(), mobile: line.optional(), ...sharing, was: z.object(sharing).nullable() })).max(1000),
  }),
  z.object({ do: z.literal("stop-splitting") }),
  z.object({ do: z.literal("take-out"), person, pick: z.enum(["back", "keep", "some"]), still: z.array(id).max(2000), put: z.int(), share: z.int() }),
  z.object({ do: z.literal("ask"), seen: z.string().max(50_000), ask: z.object({ mode: z.enum(["person", "family", "own"]), rate: line, by: line, why: line, upi: line, people: z.array(z.object({ id: person, amount: line })).max(1000) }) }),
  z.object({ do: z.literal("ask-sent"), person }),
  z.object({ do: z.literal("advance"), person, amount: line, paidOn: line, method: line, had: count }),
  z.object({ do: z.literal("advance-undo"), person, had: count }),
  z.object({ do: z.literal("settling"), on: z.boolean() }),
  z.object({ do: z.literal("paid"), from: person, to: person, amount: count }),
  z.object({ do: z.literal("paid-undo"), id }),
  z.object({ do: z.literal("my-cost"), again, cost: z.object({ id: id.nullable(), version: count, title: line, amount: line, split: line, who }) }),
  z.object({ do: z.literal("my-cost-delete"), id, version: count }),
  z.object({ do: z.literal("i-paid"), to: person, amount: count, kind: z.enum(["settle", "advance"]), method: z.enum(["upi", "cash"]) }),
  z.object({ do: z.literal("i-paid-undo"), id }),
  z.object({ do: z.literal("arrived"), id, yes: z.boolean() }),
  z.object({ do: z.literal("upi"), upi: line }),
  z.object({ do: z.literal("bill"), id, path: line.nullable() }),
]) satisfies z.ZodType<AppChange>;

type Result = Done & { changed?: true; id?: string; link?: string };
const no = (message: string, changed?: true): Result => ({ ok: false, message, ...(changed && { changed }) });

/** One change from the app, by the website's own rules. Answers with the event as it is afterwards. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const parsed = change.safeParse(await req.json().catch(() => null));
  return asUser(req, async (who) => {
    if (!parsed.success) return answer({ ok: false, error: "Something in that form doesn’t look right. Please check it." } satisfies AppChanged);
    const result = await make(who, slug, parsed.data);
    if (!result) return refuse("You can’t see this event any more.", 404);
    if (result.ok) revalidatePath("/host", "layout");
    // Saved is saved: failing to read the event back must not look like a failed save.
    const gone = result.ok && parsed.data.do === "delete-event";
    const event = !gone && (result.ok || result.changed) ? await appEvent(who, slug).catch((err) => (console.error("event not read after a change", err), null)) : null;
    return answer((result.ok ? { ok: true, ...(result.id && { id: result.id }), ...(result.message && { message: result.message }), ...(result.link && { link: result.link }), event } : { ok: false, error: result.message, ...(result.changed && { changed: true, event }) }) satisfies AppChanged);
  });
}

type Guests = Extract<AppChange, { do: "reply" | "reply-for" | "add" | "edit" | "delete" }>;
const isGuests = (c: AppChange): c is Guests => ["reply", "reply-for", "add", "edit", "delete"].includes(c.do);
const isEvent = (c: AppChange): c is AppEventChange =>
  ["event", "fn-add", "fn-delete", "host-add", "host-edit", "host-remove", "host-resend", "access", "join", "friend-remove", "clear-reply", "delete-event"].includes(c.do);

const inWords = (r: Outcome): Result =>
  refused(r) ? (typeof r === "string" ? no(r) : no("This changed a moment ago, so nothing was saved. Look at it as it is now, then try again.", true)) : { ok: true, message: "", ...(r?.id && { id: r.id }) };

async function make(who: Extract<SignedIn, { ok: true }>, slug: string, c: AppChange): Promise<Result | null> {
  if (c.do === "reply") return ownReply(who, slug, c);
  const gate = await hostOf(who, slug);
  if (!gate.ok && !isGuests(c) && !isEvent(c)) {
    const friend = await friendOf(who, slug);
    return friend && inWords(await friendCost(friend, who.userId, c));
  }
  if (!gate.ok) return null;
  const { host } = gate;
  if (isEvent(c)) {
    const r = await changeEvent(host, c);
    if (r.ok && (c.do === "clear-reply" || c.do === "delete-event")) revalidatePath("/r/[token]", "page");
    if (r.ok) revalidatePath(`/e/${slug}`, "layout");
    return r;
  }
  if (!isGuests(c)) return inWords(await hostCost(host, c));
  if (!canEdit(host.event.kind)) return no("Weddings are changed on the website for now.");
  if (c.do === "add") {
    const r = await addFamily(host, toFields(host, c.now, "add"));
    return r.ok ? { ok: true, message: "" } : no(r.check?.rows.flatMap((x) => x.errors).join(" ") || r.error);
  }
  const hh = await householdFor(host, c.id);
  // Already gone is what they asked for.
  if (!hh) return c.do === "delete" ? { ok: true, message: "" } : no("That family isn’t on your list any more. Nothing was saved.", true);
  if (c.do === "delete") return hh.responses.length ? no("They have replied, so they can’t be deleted. Mark them as not coming instead.", true) : removeFamily(host, hh);
  if (c.do === "reply-for") return recordAnswers(host, hh, c.answers, c.seen);
  const { form: merged, clash } = mergeForm(c.was, c.now, familyForm(hh));
  if (clash.length) return no(`Someone else has changed the ${clash.join(" and the ")} since you opened this. Nothing was saved.`, true);
  return saveDetails(host, hh, toFields(host, merged, "edit"));
}

/** The website's form, filled in: both go through the same checks. */
function toFields(host: HostContext, f: AppFamilyForm, to: "add" | "edit"): FormData {
  const fd = new FormData();
  const put = (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => fd.set(k, v));
  put({ [to === "add" ? "name" : "nameEn"]: f.name, nameMr: f.nameMr, mobile: f.mobile, email: f.email, location: f.place, lang: f.lang, cap: f.count, notes: f.notes, group: f.groupId });
  const all = host.functions.every((x) => f.functionIds.includes(x.id));
  // Adding goes by name, as in a sheet.
  if (to === "add" && all) fd.append("functions", "all");
  else for (const x of host.functions) if (f.functionIds.includes(x.id)) fd.append("functions", to === "add" ? x.name.en : x.id);
  return fd;
}

/** A friend's reply for their own family, as on their reply page. */
async function ownReply(who: Extract<SignedIn, { ok: true }>, slug: string, c: Extract<AppChange, { do: "reply" }>): Promise<Result | null> {
  const friend = await friendOf(who, slug);
  const view = friend && (await getStore().getHouseholdByToken(friend.household.token));
  if (!view) return null;
  if (Date.now() > Date.parse(view.event.cutoffAt)) return no("Replies are now closed. For any change, please call the host.");
  const r = normalise(c.answers, view.functions, view.party?.inviteFor === "person");
  if (!r.ok) return r.error === "one_person" ? no("This invitation is only for you, so your reply counts one person. Choose 1 and send it again.") : r.error === "missing_function" || r.error === "unknown_function" ? no("The host has changed the event since you opened this. Nothing was saved: go back and open it again.", true) : no("Please check the numbers.");
  if (!(await saveRepliesIfSame(view.household.id, r.answers, c.seen, { source: "link" }))) return no("Your family’s reply has changed since you opened it. Nothing was saved.", true);
  if (view.saidBefore) await settleChange(view.household.id);
  revalidatePath(`/r/${friend.household.token}`);
  return { ok: true, message: "" };
}
