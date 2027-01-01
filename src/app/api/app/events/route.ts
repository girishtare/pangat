import { invitedEvents } from "@/app/host/invited";
import { MIN_APP, type AppEventCard, type AppEvents } from "@/lib/appApi";
import { answer, asUser } from "@/lib/appRoute";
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
