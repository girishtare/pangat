import Link from "next/link";
import { BedDouble } from "lucide-react";
import { formatRupees } from "@/lib/expenses";
import { forecast } from "@/lib/forecast";
import type { HostContext } from "@/lib/host";
import { entryWords } from "@/lib/inviteFor";
import { formatDay } from "@/lib/i18n";
import { waitingFamilies } from "@/lib/party";
import { dueOf, type SharedExpense } from "@/lib/sharedExpenses";
import type { GuestRow } from "@/lib/store/supabase";
import { nightCounts, tripHeadline, tripRange } from "@/lib/trip";
import type { DashboardData } from "@/lib/types";
import { dayMonth } from "@/lib/when";
import { PageHeader } from "../ui/kit";
import { FirstSteps } from "./HomeCards";
import { StillToReply } from "./PartyHome";

const n = (v: number) => v.toLocaleString("en-IN");
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Home for a trip: a headcount for each day, who sleeps over, and who is there when. Design: 31 Dec. */
export default function TripHome({
  host,
  data,
  guests,
  invitedOn,
  base,
  over,
  expenses,
}: {
  host: HostContext;
  data: DashboardData;
  guests: GuestRow[];
  invitedOn: Set<string>;
  base: string;
  over: boolean;
  /** The owner's; empty for a co-owner. */
  expenses: SharedExpense[];
}) {
  const root = `/host/e/${host.event.slug}`;
  const one = host.event.inviteFor === "person";
  const [entry, entries] = entryWords(one);
  const closed = Date.now() > new Date(host.event.cutoffAt).getTime();
  const days = data.functions;
  const replies = `replies ${closed ? "closed" : "close"} on ${formatDay(host.event.cutoffAt, "en")}`;

  if (guests.length === 0 || days.length === 0) {
    return (
      <>
        <PageHeader title={`${host.event.name.en} is ready`} subtitle={`A headcount for each day fills up here as ${entries} reply.`} />
        <FirstSteps
          steps={[
            { title: "Trip created", detail: `${tripRange(days.map((d) => d.startsAt)) ?? "No days yet"}.`, done: true },
            { title: "Add your guests", detail: one ? "Add one entry per person. Each gets their own link, and each counts as one." : "One entry per family. Type them in or bring an Excel file.", href: `${root}/guests`, action: "Add guests" },
            { title: "Send the invitations", detail: `Each ${entry} gets their own WhatsApp link, and picks their days.`, href: `${root}/whatsapp`, action: "See invitations" },
            ...(host.canManage
              ? [{ title: "Share the work", detail: "Invite up to 3 co-owners to help with the list.", href: `${root}/settings`, action: "Invite a co-owner" }]
              : []),
          ]}
        />
      </>
    );
  }

  const rates = { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate };
  const per = days.map((d) => ({ d, f: forecast(data.facts.filter((x) => x.functionId === d.id), rates) }));
  const fact = new Map(data.facts.map((f) => [`${f.householdId} ${f.functionId}`, f]));

  // Coming first, then those still to reply, then those who can't.
  const rows = [...guests]
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn))
    .map((g) => {
      const heads = days.map((d) => {
        const f = fact.get(`${g.id} ${d.id}`);
        return !f || f.status === "pending" ? null : f.heads;
      });
      const state = heads.some((h) => h) ? ("coming" as const) : heads.every((h) => h === 0) ? ("no" as const) : ("waiting" as const);
      return { g, heads, state };
    })
    .sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  const nights = nightCounts(rows.map((r) => r.heads), days.length);
  const waiting = waitingFamilies(
    [...guests].sort((a, b) => a.nameEn.localeCompare(b.nameEn)).map((g) => ({ ...g, groupId: null, invited: g.invite.waSent || g.invite.cardSent || invitedOn.has(g.id) })),
    null,
  );
  const next = expenses.filter((e) => dueOf(e) > 0 && e.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
  const cell = "border-b border-line px-1.5 text-center tabular-nums";

  return (
    <>
      <PageHeader
        title={tripHeadline(
          per.map(({ d, f }) => ({ startsAt: d.startsAt, expected: f.expected })),
          over,
        )}
        subtitle={`Your fullest day · ${replies}`}
      />

      <div className="grid gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] sm:gap-3">
        {per.map(({ d, f }) => (
          <section key={d.id} className="card flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <h2 className="font-display text-[1.125rem] text-ink">{d.name.en}</h2>
              {d.plan && <p className="wrap-names text-sm text-ink-soft">{d.plan}</p>}
              <p className="mt-1.5 text-sm">
                {n(f.confirmedHeads)} said yes
                {f.confirmedHeads > 0 && d.catered && (d.vegOnly ? ", all veg" : `: ${n(f.veg)} veg, ${n(f.nonveg)} non-veg`)}
              </p>
            </div>
            <p className="text-right">
              <span className="font-display text-[2.125rem] leading-none tabular-nums text-kumkum">{n(f.expected)}</span> <span className="text-sm text-ink-soft">expected</span>
            </p>
          </section>
        ))}
      </div>

      <section className="mt-3 flex flex-wrap items-center gap-x-7 gap-y-1.5 rounded-[1.25rem] bg-kumkum-soft px-5 py-3.5" aria-label="Sleeping over">
        <span className="flex items-center gap-2 font-bold text-kumkum">
          <BedDouble className="h-[18px] w-[18px]" aria-hidden="true" />
          Sleeping over
        </span>
        {nights.map((count, i) => (
          <span key={days[i].id}>
            {days.length > 7 ? days[i].name.en : days[i].name.en.split(" ")[0]} night <strong className="tabular-nums">{n(count)}</strong>
          </span>
        ))}
        <span className="text-sm text-ink-soft">From replies so far. Someone there on both days is counted for the night between.</span>
      </section>

      <div className="mt-4 grid items-start gap-3.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-[18px]">
        <section className="card min-w-0 p-4 sm:p-[18px]" aria-labelledby="when">
          <h2 id="when" className="font-display text-[1.25rem] text-ink">
            Who&apos;s there when
          </h2>
          <div className="relative mt-1.5 overflow-x-auto">
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr className="text-[0.8125rem] text-ink-soft">
                  <th scope="col" className="border-b border-line py-2 pr-2 text-left font-semibold">
                    {one ? "Guest" : "Family"}
                  </th>
                  {days.map((d) => (
                    <th key={d.id} scope="col" className="whitespace-nowrap border-b border-line px-1.5 py-2 text-center font-semibold">
                      {d.name.en.split(" ").slice(0, 2).join(" ")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ g, heads, state }) => (
                  <tr key={g.id}>
                    <th scope="row" className="border-b border-line py-2 pr-2 text-left font-semibold">
                      <Link href={`${root}/guests/${g.id}`} className="wrap-names hover:underline">
                        {g.nameEn}
                      </Link>
                    </th>
                    {state === "coming" ? (
                      heads.map((h, i) => (
                        <td key={days[i].id} className={`h-12 ${cell}`}>
                          {h ? (
                            <span className="inline-block min-w-[34px] rounded-[10px] bg-kumkum-soft py-1 font-semibold text-kumkum">{one ? <span aria-label="there">✓</span> : h}</span>
                          ) : h === null ? (
                            <span className="text-haldi-deep">
                              ?<span className="sr-only"> not answered</span>
                            </span>
                          ) : (
                            <span className="text-ink-soft">
                              –<span className="sr-only"> not there</span>
                            </span>
                          )}
                        </td>
                      ))
                    ) : (
                      <td colSpan={days.length} className={`h-12 text-sm ${cell} ${state === "no" ? "text-ink-soft" : "font-semibold text-haldi-deep"}`}>
                        {state === "no" ? "Can’t come" : `Still to reply${one || g.softCap === null ? "" : `, ${n(g.softCap)} ${g.softCap === 1 ? "person" : "people"}`}`}
                      </td>
                    )}
                  </tr>
                ))}
                <tr className="font-bold">
                  <th scope="row" className="py-2 pr-2 text-left">
                    Said yes
                  </th>
                  {per.map(({ d, f }) => (
                    <td key={d.id} className="h-11 text-center tabular-nums">
                      {n(f.confirmedHeads)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid min-w-0 gap-3.5 lg:gap-[18px]">
          <StillToReply host={host} base={base} waiting={waiting} stopped={closed || over} />
          {expenses.length > 0 && (
            <section className="card p-[18px] sm:px-[22px]">
              <p className="font-bold">{formatRupees(expenses.reduce((sum, e) => sum + e.amount, 0))} of costs so far</p>
              {next && (
                <p className="wrap-names text-sm text-ink-soft">
                  Next: {next.title}, {formatRupees(dueOf(next))} by {dayMonth(next.dueDate!)}
                </p>
              )}
              <Link href={`${root}/expenses`} className="inline-flex min-h-11 items-center font-bold text-kumkum underline underline-offset-2">
                Open expenses
              </Link>
            </section>
          )}
          <section className="card bg-sand-soft px-5 py-[18px]">
            <h2 className="mb-1 text-base font-bold">How expected is worked out</h2>
            <p className="text-[0.9375rem]">
              For each day: {pct(rates.yesShowRate)} of the {one ? "guests" : "people"} who said yes, plus {pct(rates.pendingShowRate)} of those still to reply.
            </p>
            {host.canManage && (
              <Link href={`${root}/settings`} className="mt-1 inline-flex min-h-11 items-center font-bold text-kumkum underline underline-offset-2">
                Change these in settings
              </Link>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

const ORDER = { coming: 0, waiting: 1, no: 2 };
