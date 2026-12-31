import Link from "next/link";
import { Info, Settings } from "lucide-react";
import { hostGate } from "@/lib/host";
import { formatDay } from "@/lib/i18n";
import { canSeeLookup } from "@/lib/lookup";
import { dueOf, formatRupees } from "@/lib/expenses";
import { forecast } from "@/lib/forecast";
import { pageShown } from "@/lib/pages";
import { SIDE_IN_TEXT, SIDE_NAME, SIDE_POSSESSIVE, factsFor, scopesFor, type Scope } from "@/lib/sides";
import { listPendingLookups, loadNudges, recordDashboardView } from "@/lib/store/admin";
import { loadExpenses } from "@/lib/store/expenses";
import { loadBook } from "@/lib/store/sharedExpenses";
import { publicBaseUrl } from "@/lib/site";
import { listGuests, listHelpers, listTasks, loadDashboard } from "@/lib/store/supabase";
import { sortTasks, todayIst } from "@/lib/todo";
import type { DashboardData, FunctionInfo } from "@/lib/types";
import { dayMonth, shortDay, shortWhen } from "@/lib/when";
import { EmptyState, PageHeader } from "../../../ui/kit";
import Dashboard from "../../Dashboard";
import { ActionCard, FirstSteps, type Step } from "../../HomeCards";
import { EventShell, GateMessage } from "../../HostChrome";
import PartyHome from "../../PartyHome";
import TripHome from "../../TripHome";

import { hasFriends } from "@/lib/friends";
import { countWaiting } from "@/lib/store/group";

export const dynamic = "force-dynamic";

const SWITCH_LABELS: Record<Scope, { long: string; short: string }> = {
  both: { long: "Both sides", short: "Both" },
  bride: { long: SIDE_NAME.bride, short: SIDE_POSSESSIVE.bride },
  groom: { long: SIDE_NAME.groom, short: SIDE_POSSESSIVE.groom },
};

const NOTICE =
  "mb-4 flex flex-col gap-2.5 rounded-[14px] border border-haldi bg-haldi-soft px-4 py-3.5 lg:mb-[22px] lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-4 lg:px-[18px]";
const NOTICE_LINK = "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-card px-4 font-bold text-ink hover:bg-paper";

export default async function EventDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ side?: string; group?: string }>;
}) {
  const { slug } = await params;
  const { side: wanted, group: wantedGroup } = await searchParams;
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="Home" />;
  const { host } = gate;

  // Evidence for the review: did the hosts (the parents) look at the dashboard?
  await recordDashboardView(host.event.id, host.userId).catch((err) => console.error("dashboard view not recorded", err));

  // Loaded as the host: row-level security limits rows to their side.
  const data = await loadDashboard(host.client, slug);
  const waiting = (await listPendingLookups(host.event.id)).filter((r) =>
    canSeeLookup(host.side, r.opened.side, r.matched?.side ?? null),
  ).length;
  if (!data) return <GateMessage gate={{ ok: false, reason: "not_host", email: host.email }} title="Home" />;

  // Which side to show. A co-owner only ever gets their own side (scopesFor
  // returns just that), whatever ?side= says; the owner can switch.
  const scopes = scopesFor(host.side, data.facts);
  const scope: Scope = scopes.find((s) => s === wanted) ?? scopes[0];

  const closed = Date.now() > new Date(host.event.cutoffAt).getTime();
  const base = `/host/e/${slug}`;
  const hasData = data.functions.length > 0 && data.facts.length > 0;
  // The last function is over (by 12 hours): nothing left to chase.
  const over = data.functions.length > 0 && Date.now() > Math.max(...data.functions.map((f) => Date.parse(f.startsAt))) + 12 * 3600_000;

  // People who opened a link that wasn't theirs.
  const lookups = waiting > 0 && (
    <div
      role="status"
      className={NOTICE}
    >
      <Info className="hidden h-[22px] w-[22px] shrink-0 text-haldi-deep lg:block" aria-hidden="true" />
      <span className="min-w-0 lg:flex-1">
        <strong>
          {waiting} {waiting === 1 ? "person" : "people"}
        </strong>{" "}
        opened a link that wasn&apos;t theirs and {waiting === 1 ? "is" : "are"} waiting for their own.
      </span>
      <Link
        href={`${base}/guests#wrong-link`}
        className={NOTICE_LINK}
      >
        Send their links
      </Link>
    </div>
  );

  // Events other than weddings have their own Home.
  if (host.event.kind !== "wedding") {
    const trip = host.event.kind === "trip";
    const [guests, nudges, site, book, toCheck] = await Promise.all([
      listGuests(host.client, host.event.id),
      loadNudges(host.event.id),
      publicBaseUrl(),
      trip && host.canManage ? loadBook(host.client, host.event.id) : null,
      host.canManage && hasFriends(host.event.kind) ? countWaiting(host.event.id) : 0,
    ]);
    const check = toCheck > 0 && (
      <div role="status" className={NOTICE}>
        <Info className="hidden h-[22px] w-[22px] shrink-0 text-haldi-deep lg:block" aria-hidden="true" />
        <span className="min-w-0 lg:flex-1">
          <strong>
            {toCheck} {toCheck === 1 ? "person" : "people"}
          </strong>{" "}
          signed in from your group link and {toCheck === 1 ? "is" : "are"} waiting for you to say who they are.
        </span>
        <Link href={`${base}/whatsapp#check`} className={NOTICE_LINK}>
          Check who they are
        </Link>
      </div>
    );
    const invitedOn = new Set([...nudges].filter(([, v]) => v.invite).map(([id]) => id));
    if (trip) {
      return (
        <EventShell host={host} current="dashboard">
          {lookups}
          {check}
          <TripHome host={host} data={data} guests={guests} invitedOn={invitedOn} base={site} over={over} expenses={book?.expenses ?? []} />
        </EventShell>
      );
    }
    const group = host.event.groups.find((g) => g.id === wantedGroup)?.id ?? null;
    return (
      <EventShell host={host} current="dashboard">
        {lookups}
        {check}
        <PartyHome
          host={host}
          data={data}
          guests={guests}
          invitedOn={invitedOn}
          base={site}
          group={group}
          over={over}
        />
      </EventShell>
    );
  }

  const main = hasData ? headline(data, scope) : null;
  const title = !main
    ? "How many are coming"
    : over
      ? `${main.expected} ${main.expected === "1" ? "was" : "were"} expected ${main.where}`
      : `Expect ${main.expected} ${main.where}`;
  const replies = `Updated just now · replies ${closed ? "closed" : "close"} on ${formatDay(host.event.cutoffAt, "en")}`;
  // A co-owner, not an owner whose other side has no households yet.
  const oneSide = host.side !== null && scope !== "both";

  /** Replies to chase, money to pay (owner) and the next task. */
  async function actionCards() {
    const households = new Map<string, boolean>(); // id -> has replied to anything
    for (const f of factsFor(scope, data!.facts)) households.set(f.householdId, households.get(f.householdId) || f.status !== "pending");
    const silent = [...households.values()].filter((replied) => !replied).length;

    const [nudges, money, tasks, helpers] = await Promise.all([
      over || closed || silent === 0 ? null : loadNudges(host.event.id),
      host.canManage && pageShown(host.event, "expenses") ? loadExpenses(host.client, host.event.id) : null,
      listTasks(host.client, host.event.id),
      listHelpers(host.client, host.event.id),
    ]);

    const cards = [];
    if (!over) {
      const families = `${silent.toLocaleString("en-IN")} ${silent === 1 ? "household" : "households"}`;
      if (silent === 0) {
        cards.push(<ActionCard key="replies" title="Everyone has replied" detail="Nobody is left to chase." href={`${base}/guests`} action="Open guest list" />);
      } else if (closed) {
        cards.push(
          <ActionCard
            key="replies"
            title={`${families} never replied`}
            detail="You can still phone them and fill in their reply yourself."
            href={`${base}/guests?sort=replied`}
            action="See who to phone"
            primary
          />,
        );
      } else {
        const last = [...households.keys()].map((id) => nudges?.get(id)?.reminder ?? "").sort().pop();
        cards.push(
          <ActionCard
            key="replies"
            title={`${families} ${silent === 1 ? "hasn't" : "haven't"} replied`}
            detail={last ? `Last reminder went out on ${shortDay(last)}.` : "No reminder sent yet."}
            href={`${base}/whatsapp?tab=list&kind=reminder`}
            action="Remind them on WhatsApp"
            primary
          />,
        );
      }
    }

    if (money) {
      const due = money.expenses.filter((e) => dueOf(e) > 0);
      const total = due.reduce((sum, e) => sum + dueOf(e), 0);
      const next = due.filter((e) => e.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
      cards.push(
        <ActionCard
          key="money"
          title={total > 0 ? `${formatRupees(total)} still to pay` : money.expenses.length ? "Nothing left to pay" : "No expenses yet"}
          detail={
            next
              ? `Next: ${next.vendor || next.title}, ${formatRupees(dueOf(next))} by ${dayMonth(next.dueDate!)}.`
              : total > 0
                ? "No due date set."
                : money.expenses.length
                  ? "Every expense is paid."
                  : "Record what the event costs and who pays."
          }
          href={`${base}/expenses`}
          action="Open money"
        />,
      );
    }

    const open = sortTasks(tasks.filter((t) => t.status !== "done"))[0];
    const hasTodo = pageShown(host.event, "todo");
    const who = open && helpers.find((h) => h.id === open.helperId)?.fullName;
    if (hasTodo) cards.push(
      <ActionCard
        key="todo"
        title={open ? "Next to do" : "Nothing to do"}
        detail={
          open
            ? `${open.title} · ${open.dueOn < todayIst() ? "Was due" : "Due"} ${dayMonth(open.dueOn)}${who ? ` (${who})` : ""}`
            : "No tasks are waiting."
        }
        href={`${base}/todo`}
        action="Open to-do"
      />,
    );

    return <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3.5 lg:gap-[18px]">{cards}</div>;
  }

  return (
    <EventShell host={host} current="dashboard">
      <div className="flex flex-col gap-3.5 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-4">
        <PageHeader title={title} subtitle={oneSide ? `From ${SIDE_IN_TEXT[scope]}. You see ${SIDE_IN_TEXT[scope]} only. ${replies}` : replies} />
        {hasData && scopes.length > 1 && (
          <nav aria-label="Side" className="-mt-1 mb-4 grid grid-cols-3 gap-1 rounded-xl border border-line bg-sand-soft p-1 lg:mb-6 lg:mt-0 lg:inline-flex">
            {scopes.map((s) => {
              const active = s === scope;
              return (
                <Link
                  key={s}
                  href={s === scopes[0] ? base : `${base}?side=${s}`}
                  aria-current={active ? "true" : undefined}
                  className={`flex min-h-10 items-center justify-center rounded-lg px-2 text-sm font-semibold lg:px-4 ${
                    active ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <span className="lg:hidden">{SWITCH_LABELS[s].short}</span>
                  <span className="hidden lg:inline">{SWITCH_LABELS[s].long}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {lookups}

      {data.functions.length === 0 ? (
        <EmptyState icon={Settings} title="No functions yet">
          {host.canManage ? (
            <>
              Add the event&apos;s functions in{" "}
              <Link href={`${base}/settings`} className="font-semibold text-kumkum underline">
                Event settings
              </Link>
              .
            </>
          ) : (
            "The event's owner hasn't added any functions yet."
          )}
        </EmptyState>
      ) : data.facts.length === 0 ? (
        <FirstSteps steps={firstSteps(base, data.functions, host.canManage && pageShown(host.event, "numbers"))} />
      ) : (
        <Dashboard data={data} scope={scope} settingsHref={host.canManage ? `${base}/settings` : null} actions={await actionCards()} />
      )}
    </EventShell>
  );
}

/** The big figure: the function called Wedding, else the one expecting most people. */
function headline(data: DashboardData, scope: Scope): { expected: string; where: string } {
  const rates = { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate };
  const facts = factsFor(scope, data.facts);
  const per = data.functions.map((fn) => ({ fn, expected: forecast(facts.filter((x) => x.functionId === fn.id), rates).expected }));
  const wedding = per.find(({ fn }) => /^wedding$/i.test(fn.name.en.trim()));
  const top = wedding ?? per.reduce((a, b) => (b.expected > a.expected ? b : a));
  return { expected: top.expected.toLocaleString("en-IN"), where: wedding ? "at the wedding" : `for ${top.fn.name.en}` };
}

function firstSteps(base: string, functions: FunctionInfo[], numbers: boolean): Step[] {
  const first = functions[0];
  const steps: Step[] = [
    { title: "Event created", detail: `${first.name.en}, ${shortWhen(first.startsAt)}.`, done: true },
    { title: "Add your guests", detail: "One entry per household. Type them in or bring an Excel file.", href: `${base}/guests`, action: "Add guests" },
    { title: "Send the invitations", detail: "Each household gets its own WhatsApp link.", href: `${base}/whatsapp`, action: "See invitations" },
  ];
  if (numbers) {
    steps.push({ title: "Write down your family's guess", detail: "What you'd have ordered anyway, to compare later.", href: `${base}/numbers`, action: "Add the guess" });
  }
  return steps;
}
