import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invitedEvents } from "@/app/host/invited";
import { MIN_APP, type AppEventCard, type AppEvents, type AppNewEvent } from "@/lib/appApi";
import { answer, asUser } from "@/lib/appRoute";
import { makeEvent } from "@/lib/createEvent";
import { expectedLine } from "@/lib/expectedLine";
import { listMyEvents } from "@/lib/host";
import { sideName } from "@/lib/sides";
import { joinSavedEvents } from "@/lib/store/group";
import { loadDashboard } from "@/lib/store/supabase";
import { tripRange } from "@/lib/trip";
import { dayMonthYear } from "@/lib/when";

export { OPTIONS } from "@/lib/appRoute";

/** Your events, as on /host: hosted and invited in one list, soonest first. */
export const GET = (req: Request) =>
  asUser(req, async (who) => {
    const [mine, invited] = await Promise.all([listMyEvents(who.client), joinSavedEvents(who.userId, who.email).then(() => invitedEvents(who.userId))]);
    const hosted = await Promise.all(
      mine.map(async (e): Promise<AppEventCard> => {
        const text = expectedLine(e.kind, await loadDashboard(who.client, e.slug));
        return {
          slug: e.slug,
          name: e.name.en,
          kind: e.kind,
          as: "host",
          badge: e.role === "owner" ? "Hosting" : e.kind === "wedding" ? `Co-owner · ${sideName(e.side)}` : "Co-owner",
          startsAt: e.firstStartsAt,
          when: !e.firstStartsAt ? null : e.kind === "trip" ? tripRange([e.firstStartsAt, e.lastStartsAt!]) : dayMonthYear(e.firstStartsAt),
          line: text ? { text, owes: false } : null,
        };
      }),
    );
    const events = [...hosted, ...invited.map((e): AppEventCard => ({ slug: e.slug, name: e.name, kind: e.kind, as: "guest", badge: "Invited", startsAt: e.startsAt, when: e.when, line: e.line }))];
    events.sort((a, b) => (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9"));
    return answer({ ok: true, email: who.email, minApp: MIN_APP, events } satisfies AppEvents & { ok: true });
  });

const line = z.string().max(1000).transform((v) => v.replace(/\s+/g, " ").trim());
const day = z.string().max(10);
const made = z.object({
  kind: line, secondLang: line, answers: z.record(z.string().max(20), line), nameEn: line, nameMr: line, date: day, last: day, cutoff: day,
  functions: z.array(z.object({ en: line, mr: line, date: day, time: z.string().max(5), food: line })).max(20),
  food: line, plans: z.record(day, line), groups: z.array(line).max(20), askArrival: z.boolean(), inviteFor: line.optional(), mark: z.string().regex(/^[a-z0-9]{4}$/),
}) satisfies z.ZodType<AppNewEvent>;

/** Create an event, by the website's own rules. */
export const POST = (req: Request) =>
  asUser(req, async (who) => {
    const sent = made.safeParse(await req.json().catch(() => null));
    if (!sent.success) return answer({ ok: false, error: "Something in that form doesn’t look right. Please check it." });
    if (sent.data.kind === "wedding") return answer({ ok: false, error: "Weddings are made on the website for now." });
    const r = await makeEvent(who.userId, sent.data, sent.data.mark);
    if (!r.ok) return answer({ ok: false, error: r.errors.join(" ") });
    revalidatePath("/host", "layout");
    return answer({ ok: true, slug: r.slug });
  });
