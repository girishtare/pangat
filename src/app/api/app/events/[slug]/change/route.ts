import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AppChange, AppChanged, AppFamilyForm } from "@/lib/appApi";
import { appEvent, canEdit } from "@/lib/appEvent";
import { familyForm, mergeForm } from "@/lib/appForms";
import { answer, asUser, refuse } from "@/lib/appRoute";
import { addFamily, householdFor, recordAnswers, removeFamily, saveDetails, type Done } from "@/lib/guestChanges";
import { friendOf } from "@/lib/guest";
import { hostOf, type HostContext, type SignedIn } from "@/lib/host";
import { getStore } from "@/lib/store";
import { saveRepliesIfSame } from "@/lib/store/supabase";
import { answersSchema, normalise } from "@/lib/validate";

export { OPTIONS } from "@/lib/appRoute";

const id = z.uuid();
const line = z.string().max(1000);
const seen = z.record(z.string(), z.string().max(60));
const form = z.object({ name: line, nameMr: line, mobile: line, email: line, place: line, lang: z.enum(["both", "en", "mr"]), count: line, notes: line, groupId: line, functionIds: z.array(id).max(20) });
const change = z.discriminatedUnion("do", [
  z.object({ do: z.literal("reply"), answers: answersSchema, seen }),
  z.object({ do: z.literal("reply-for"), id, answers: answersSchema, seen }),
  z.object({ do: z.literal("add"), now: form }),
  z.object({ do: z.literal("edit"), id, was: form, now: form }),
  z.object({ do: z.literal("delete"), id }),
]) satisfies z.ZodType<AppChange>;

type Result = Done & { changed?: true };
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
    const event = result.ok || result.changed ? await appEvent(who, slug).catch((err) => (console.error("event not read after a change", err), null)) : null;
    return answer((result.ok ? { ok: true, event } : { ok: false, error: result.message, ...(result.changed && { changed: true, event }) }) satisfies AppChanged);
  });
}

async function make(who: Extract<SignedIn, { ok: true }>, slug: string, c: AppChange): Promise<Result | null> {
  if (c.do === "reply") return ownReply(who, slug, c);
  const gate = await hostOf(who, slug);
  if (!gate.ok) return null;
  const { host } = gate;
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
  const r = normalise(c.answers, view.functions);
  if (!r.ok) return r.error === "missing_function" || r.error === "unknown_function" ? no("The host has changed the event since you opened this. Nothing was saved: go back and open it again.", true) : no("Please check the numbers.");
  if (!(await saveRepliesIfSame(view.household.id, r.answers, c.seen, { source: "link" }))) return no("Your family’s reply has changed since you opened it. Nothing was saved.", true);
  revalidatePath(`/r/${friend.household.token}`);
  return { ok: true, message: "" };
}
