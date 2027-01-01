import Link from "next/link";
import { redirect } from "next/navigation";
import { listMyEvents, signedInUser, type MyEvent } from "@/lib/host";
import { sideName } from "@/lib/sides";
import { forecast } from "@/lib/forecast";
import { KIND_NAME } from "@/lib/newEvent";
import { loadDashboard } from "@/lib/store/supabase";
import type { DashboardData } from "@/lib/types";
import { getStore } from "@/lib/store";
import { joinSavedEvents } from "@/lib/store/group";
import { fullestDay, tripRange } from "@/lib/trip";
import { dayMonthYear } from "@/lib/when";
import { invitedEvents, type InvitedEvent } from "./invited";
import { ArrowRight, CalendarDays, PartyPopper, Plus } from "lucide-react";
import Dashboard from "./Dashboard";
import AccountHeader from "./AccountHeader";

export const dynamic = "force-dynamic";

/** "25 expected", "19 expected for lunch"; nothing until there are guests. */
function expectedLine(kind: string, data: DashboardData | null): string | null {
  if (!data || data.facts.length === 0 || data.functions.length === 0) return null;
  const rates = { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate };
  const per = data.functions.map((fn) => ({ fn, expected: forecast(data.facts.filter((x) => x.functionId === fn.id), rates).expected }));
  if (kind === "trip") {
    const day = fullestDay(per.map(({ fn, expected }) => ({ startsAt: fn.startsAt, expected })));
    return `${day.expected.toLocaleString("en-IN")} expected on ${day.when}`;
  }
  const wedding = per.find(({ fn }) => /^wedding$/i.test(fn.name.en.trim()));
  const fed = per.filter(({ fn }) => fn.catered);
  const top = wedding ?? (fed.length ? fed : per).reduce((a, b) => (b.expected > a.expected ? b : a));
  const n = `${top.expected.toLocaleString("en-IN")} expected`;
  if (wedding) return `${n} at the wedding`;
  return per.length === 1 ? n : `${n} for ${top.fn.name.en.toLowerCase()}`;
}

export default async function HostHome({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const who = await signedInUser();

  if (!who.ok && who.reason === "demo") {
    const data = await getStore().getDashboard("demo-wedding");
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-2xl text-kumkum">{data?.event.name.en ?? "Demo"}</h1>
        <p className="mt-1 mb-6 text-ink-soft">Demo data. Sign-in, the guest list and event settings need a database.</p>
        {data && <Dashboard data={data} scope="both" settingsHref={null} />}
      </main>
    );
  }
  if (!who.ok && who.reason === "signed_out") redirect("/host/login");
  if (!who.ok) {
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <h1 className="text-[1.3125rem] font-bold text-kumkum">Host</h1>
        <p className="mt-3">Host sign-in is not set up yet (SUPABASE_PUBLISHABLE_KEY is missing).</p>
      </main>
    );
  }

  const [events, invited] = await Promise.all([
    listMyEvents(who.client),
    // First let them in wherever a host has saved their email.
    joinSavedEvents(who.userId, who.email).then(() => invitedEvents(who.userId)),
  ]);
  const { all } = await searchParams;
  // Most people have one event: take them straight to it.
  if (events.length + invited.length === 1 && !all) redirect(events.length ? `/host/e/${events[0].slug}` : `/e/${invited[0].slug}`);
  // Read as this host, so a one-side co-owner's figure is their side's.
  const expected = new Map(
    await Promise.all(events.map(async (e) => [e.slug, expectedLine(e.kind, await loadDashboard(who.client, e.slug))] as const)),
  );

  // One list, soonest first, whether they host it or are invited.
  const cards = [
    ...events.map((e) => ({ at: e.firstStartsAt, card: <HostedCard key={e.slug} e={e} expected={expected.get(e.slug) ?? null} /> })),
    ...invited.map((e) => ({ at: e.startsAt, card: <InvitedCard key={`invited-${e.slug}`} e={e} /> })),
  ].sort((a, b) => (a.at ?? "9").localeCompare(b.at ?? "9"));

  const create = (
    <Link href="/host/new" className="btn btn-primary min-h-12 w-full px-6 text-base sm:w-auto">
      <Plus className="h-5 w-5" aria-hidden="true" />
      Create an event
    </Link>
  );

  return (
    <div className="min-h-screen">
      <AccountHeader current="events" email={who.email} />

      <main className="mx-auto max-w-6xl px-4 pb-14 pt-6 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-[1.75rem] leading-tight text-ink sm:text-[2.125rem]">Your events</h1>
            {cards.length > 0 && <p className="mt-1 text-ink-soft">Choose an event to continue.</p>}
          </div>
          {cards.length > 0 && create}
        </div>

        {cards.length === 0 ? (
          <div className="card mt-6 flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-kumkum-soft text-kumkum">
              <PartyPopper className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="font-display text-[1.25rem] text-ink">No events yet</p>
            <p className="max-w-md text-ink-soft [overflow-wrap:anywhere]">
              Invited to something? Open the link you were sent, or ask the host to save <strong className="font-semibold text-ink">{who.email}</strong> as your email. The event then shows here.
            </p>
            <p className="max-w-md text-ink-soft">Hosting? It takes about a minute to set up.</p>
            {create}
          </div>
        ) : (
          /* Two cards a row from tablets up, one on phones. */
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {cards.map((c) => c.card)}
          </ul>
        )}
        <p className="mt-10 border-t border-line pt-3">
          <Link href="/account/delete" className="inline-flex min-h-11 items-center text-sm text-ink-soft underline underline-offset-2 hover:text-danger">
            Delete my account
          </Link>
        </p>
      </main>
    </div>
  );
}

function HostedCard({ e, expected }: { e: MyEvent; expected: string | null }) {
  return (
    <li className="flex">
      <article className="card relative flex w-full flex-col p-5 transition-colors hover:border-kumkum">
        <span className="badge badge-yes self-start whitespace-normal">
          {e.role === "owner" ? "Hosting" : e.kind === "wedding" ? `Co-owner · ${sideName(e.side)}` : "Co-owner"}
        </span>
        <p className="mt-3 text-sm font-semibold text-ink-soft">{KIND_NAME[e.kind] ?? "Event"}</p>
        <h2 className="wrap-names font-display text-[1.25rem] leading-snug text-ink">{e.name.en}</h2>
        <p className="mt-1.5 flex items-center gap-2 text-sm text-ink-soft">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!e.firstStartsAt ? "No functions yet" : e.kind === "trip" ? tripRange([e.firstStartsAt, e.lastStartsAt!]) : dayMonthYear(e.firstStartsAt)}
        </p>
        {expected && <p className="mt-2 font-bold text-kumkum">{expected}</p>}
        <span className="min-h-4 flex-1" aria-hidden="true" />
        {/* The whole card opens the event; the button is the visible, large tap target. */}
        <Link
          href={`/host/e/${e.slug}`}
          aria-label={`Open ${e.name.en}`}
          className="btn btn-secondary btn-sm self-stretch after:absolute after:inset-0 after:rounded-[1.25rem] after:content-[''] sm:self-end"
        >
          Open event
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </article>
    </li>
  );
}

function InvitedCard({ e }: { e: InvitedEvent }) {
  return (
    <li className="flex">
      <article className="card relative flex w-full flex-col p-5 transition-colors hover:border-kumkum">
        <span className="badge badge-partly self-start">Invited</span>
        <p className="mt-3 text-sm font-semibold text-ink-soft">{KIND_NAME[e.kind] ?? "Event"}</p>
        <h2 className="wrap-names font-display text-[1.25rem] leading-snug text-ink">{e.name}</h2>
        <p className="wrap-names mt-1.5 flex items-center gap-2 text-sm text-ink-soft">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
          {[e.when, e.family].filter(Boolean).join(" · ")}
        </p>
        <p className={`mt-2 font-bold ${e.line.owes ? "text-haldi-deep" : "text-kumkum"}`}>{e.line.text}</p>
        <span className="min-h-4 flex-1" aria-hidden="true" />
        <Link href={`/e/${e.slug}`} aria-label={`Open ${e.name}`} className="btn btn-secondary btn-sm self-stretch after:absolute after:inset-0 after:rounded-[1.25rem] after:content-[''] sm:self-end">
          Open event
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </article>
    </li>
  );
}
