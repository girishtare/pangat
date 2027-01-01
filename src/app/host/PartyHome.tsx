import Link from "next/link";
import { User } from "lucide-react";
import { forecast, type Forecast } from "@/lib/forecast";
import type { HostContext } from "@/lib/host";
import { householdWhatsApp } from "@/lib/hostMessages";
import { entries, entryWords } from "@/lib/inviteFor";
import { formatDay } from "@/lib/i18n";
import { partyHeadline, waitingFamilies, type Waiting } from "@/lib/party";
import type { GuestRow } from "@/lib/store/supabase";
import type { DashboardData, FunctionInfo } from "@/lib/types";
import { shortWhen } from "@/lib/when";
import { PageHeader } from "../ui/kit";
import { EveryNumber } from "./Dashboard";
import { SendButton } from "./e/[slug]/whatsapp/WhatsAppForms";
import { FirstSteps } from "./HomeCards";

const n = (v: number) => v.toLocaleString("en-IN");
const pct = (v: number) => `${Math.round(v * 100)}%`;
const oneDecimal = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 });
/** How many families the waiting list shows before pointing to the guest list. */
const SHOWN = 10;

/** Home for an event that isn't a wedding: one headcount (or one per function), and who to chase. */
export default function PartyHome({
  host,
  data,
  guests,
  invitedOn,
  base,
  group,
  over,
}: {
  host: HostContext;
  data: DashboardData;
  guests: GuestRow[];
  /** Families with an invitation recorded as sent from here. */
  invitedOn: Set<string>;
  /** The site's address, for the links in messages. */
  base: string;
  /** The chosen group (?group=), or null for everyone. */
  group: string | null;
  over: boolean;
}) {
  const root = `/host/e/${host.event.slug}`;
  const one = host.event.inviteFor === "person";
  const [entry, entries] = entryWords(one);
  const closed = Date.now() > new Date(host.event.cutoffAt).getTime();
  const rates = { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate };
  const groups = host.event.groups;
  const inGroup = new Set(guests.filter((g) => !group || g.groupId === group).map((g) => g.id));
  const facts = data.facts.filter((f) => inGroup.has(f.householdId));
  const per = data.functions.map((fn) => ({ fn, f: forecast(facts.filter((x) => x.functionId === fn.id), rates) }));
  const replies = `replies ${closed ? "closed" : "close"} on ${formatDay(host.event.cutoffAt, "en")}`;

  if (guests.length === 0) {
    const first = data.functions[0];
    return (
      <>
        <PageHeader title={`${host.event.name.en} is ready`} subtitle={`Your headcount fills up here as ${entries} reply.`} />
        <FirstSteps
          steps={[
            { title: "Event created", detail: first ? `${first.name.en}, ${shortWhen(first.startsAt)}.` : `Your ${replies}.`, done: true },
            { title: "Add your guests", detail: one ? "Add one entry per person. Each gets their own link, and each counts as one." : "One entry per family. Type them in or bring an Excel file.", href: `${root}/guests`, action: "Add guests" },
            { title: "Send the invitations", detail: `Each ${entry} gets their own WhatsApp link.`, href: `${root}/whatsapp`, action: "See invitations" },
            ...(host.canManage
              ? [{ title: "Share the work", detail: "Invite up to 3 co-owners to help with the list.", href: `${root}/settings`, action: "Invite a co-owner" }]
              : []),
          ]}
        />
      </>
    );
  }

  const emptyGroup = group !== null && inGroup.size === 0;
  const title = emptyGroup
    ? `Nobody in ${groups.find((g) => g.id === group)?.name.en} yet`
    : per.length
    ? partyHeadline(
        per.map(({ fn, f }) => ({ name: fn.name.en, catered: fn.catered, expected: f.expected })),
        over,
      )
    : "How many are coming";
  const waiting = waitingFamilies(
    [...guests].sort((a, b) => a.nameEn.localeCompare(b.nameEn)).map((g) => ({ ...g, groupId: g.groupId ?? null, invited: g.invite.waSent || g.invite.cardSent || invitedOn.has(g.id) })),
    group,
  );
  const noCount = one ? 0 : guests.filter((g) => inGroup.has(g.id) && g.softCap === null).length;
  const single = per.length === 1 ? per[0] : null;

  return (
    <>
      <div className="flex flex-col gap-3.5 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-4">
        <PageHeader title={title} subtitle={`Updated just now · ${replies}`} />
        {groups.length > 0 && (
          <nav aria-label="Group" className="-mt-1 mb-4 flex flex-wrap gap-1 rounded-xl border border-line bg-sand-soft p-1 lg:mb-6 lg:mt-0">
            {[{ id: null as string | null, label: "Everyone" }, ...groups.map((g) => ({ id: g.id as string | null, label: g.name.en }))].map((g) => (
              <Link
                key={g.id ?? "all"}
                href={g.id ? `${root}?group=${g.id}` : root}
                aria-current={g.id === group ? "true" : undefined}
                className={`flex min-h-10 flex-1 items-center justify-center rounded-lg px-4 text-sm font-semibold lg:flex-none ${
                  g.id === group ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                }`}
              >
                {g.label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {emptyGroup ? (
        <p className="card p-[18px] text-ink-soft sm:p-[22px]">
          No {entry} is in this group.{" "}
          <Link href={`${root}/guests`} className="font-bold text-kumkum underline underline-offset-2">
            Open the guest list
          </Link>
        </p>
      ) : (
        <>
          {single ? <One fn={single.fn} f={single.f} /> : <Rows per={per} />}

          <div className="mt-5 grid items-start gap-3.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-[18px]">
            <StillToReply host={host} base={base} waiting={waiting} stopped={closed || over} />

            <section className="card bg-sand-soft px-5 py-[18px]">
              <h2 className="mb-1 text-base font-bold">How expected is worked out</h2>
              <p className="text-[0.9375rem]">
                {one ? "Guests" : "People"} who said yes × {pct(rates.yesShowRate)}, plus {one ? "guests" : "people in families"} still to reply × {pct(rates.pendingShowRate)}.
              </p>
              <ul className="mt-2 space-y-1 text-[0.9375rem]">
                {per.map(({ fn, f }) => (
                  <li key={fn.id} className="tabular-nums">
                    {per.length > 1 && <span className="font-bold">{fn.name.en}: </span>}
                    {n(f.confirmedHeads)} × {pct(rates.yesShowRate)} + {oneDecimal(f.pendingPeople)} × {pct(rates.pendingShowRate)} ={" "}
                    <strong className="text-kumkum">{n(f.expected)}</strong>
                  </li>
                ))}
              </ul>
              {noCount > 0 && (
                <p className="mt-2 text-sm text-ink-soft">
                  {n(noCount)} {noCount === 1 ? "family has no guest count. It counts" : "families have no guest count. They count"} as the usual family size.
                </p>
              )}
              {host.canManage && (
                <Link href={`${root}/settings`} className="mt-1 inline-flex min-h-11 items-center font-bold text-kumkum underline underline-offset-2">
                  Change these in settings
                </Link>
              )}
            </section>
          </div>

          <EveryNumber per={per} families one={one} />
        </>
      )}
    </>
  );
}

/** Families still to reply, each with the one thing to do about it. */
export function StillToReply({ host, base, waiting, stopped }: { host: HostContext; base: string; waiting: Waiting<GuestRow>[]; /** Closed, or over. */ stopped: boolean }) {
  const root = `/host/e/${host.event.slug}`;
  const one = host.event.inviteFor === "person";
  const groupName = (id: string | null | undefined) => host.event.groups.find((g) => g.id === id)?.name.en;
  return (
    <section className="card p-[18px] sm:p-[22px]" aria-labelledby="waiting">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="waiting" className="font-display text-[1.25rem] text-ink">
          {waiting.length === 0 ? "Everyone has replied" : `${one ? entries(waiting.length, one) : n(waiting.length)} still to reply`}
        </h2>
        {waiting.length > 0 && !stopped && (
          <Link
            href={`${root}/whatsapp?tab=list&kind=${waiting.every((w) => w.action !== "remind") ? "invite" : "reminder"}`}
            className="btn btn-primary btn-sm"
          >
            Send all on WhatsApp
          </Link>
        )}
      </div>
      <ul className="mt-2 divide-y divide-line">
        {waiting.slice(0, SHOWN).map(({ family: g, state, action }) => {
          const page = `${root}/guests/${g.id}`;
          const kind = action === "invite" ? "invite" : "reminder";
          const href = action === "mobile" || stopped ? null : householdWhatsApp(host, base, g, kind);
          return (
            <li key={g.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <Link href={page} className="wrap-names font-semibold text-ink hover:underline">
                  {g.nameEn}
                </Link>
                <p className="text-sm text-ink-soft">
                  {[groupName(g.groupId), one ? "" : g.softCap === null ? "No guest count" : `${n(g.softCap)} ${g.softCap === 1 ? "person" : "people"}`, state]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {href ? (
                <SendButton slug={host.event.slug} householdId={g.id} kind={kind} href={href} sentBefore={false} label={action === "invite" ? "Invite" : "Remind"} />
              ) : (
                <Link href={page} className="btn btn-sm whitespace-nowrap border-line bg-card text-ink hover:bg-paper">
                  {action === "mobile" ? "Add a mobile" : "Open"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {waiting.length > SHOWN && (
        <Link href={`${root}/guests?sort=replied`} className="mt-1 inline-flex min-h-11 items-center font-bold text-kumkum underline underline-offset-2">
          See all {n(waiting.length)} in the guest list
        </Link>
      )}
    </section>
  );
}

function food(fn: FunctionInfo, f: Forecast): string {
  return !fn.catered ? "No food served" : fn.vegOnly ? "All veg" : `${n(f.veg)} veg, ${n(f.nonveg)} non-veg`;
}

/** One figure per person, up to 150: bright said yes, faint still to reply. */
function People({ f }: { f: Forecast }) {
  return (
    <div className="mt-3 flex flex-wrap gap-0.5" aria-hidden="true">
      {Array.from({ length: Math.min(150, f.confirmedHeads) }, (_, i) => (
        <User key={`y${i}`} className="h-4 w-4 text-kumkum" />
      ))}
      {Array.from({ length: Math.min(150, Math.ceil(f.pendingPeople)) }, (_, i) => (
        <User key={`w${i}`} className="h-4 w-4 text-sand-deep opacity-50" />
      ))}
    </div>
  );
}

function One({ fn, f }: { fn: FunctionInfo; f: Forecast }) {
  return (
    <section className="card p-[18px] sm:p-[22px]">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 className="wrap-names font-display text-[1.375rem] leading-snug text-ink">{fn.name.en}</h2>
          <p className="text-sm text-ink-soft">{[shortWhen(fn.startsAt), fn.venue].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="badge badge-yes">{food(fn, f)}</span>
      </div>
      <dl className="mt-3.5 grid grid-cols-3 gap-2.5">
        {[
          ["Expected", n(f.expected), "text-kumkum"],
          ["Said yes", n(f.confirmedHeads), "text-ink"],
          ["Still to reply", oneDecimal(f.pendingPeople), "text-haldi-deep"],
        ].map(([label, value, colour]) => (
          <div key={label} className="rounded-xl bg-sand-soft px-3 py-2.5">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className={`font-display text-[2rem] leading-tight tabular-nums ${colour}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <People f={f} />
    </section>
  );
}

function Rows({ per }: { per: { fn: FunctionInfo; f: Forecast }[] }) {
  return (
    <div className="grid gap-3.5">
      {per.map(({ fn, f }) => (
        <section key={fn.id} className="card flex flex-wrap items-center gap-x-6 gap-y-2 px-[18px] py-3.5">
          <div className="min-w-0 flex-1 basis-44">
            <h2 className="wrap-names font-display text-[1.25rem] leading-snug text-ink">{fn.name.en}</h2>
            <p className="text-sm text-ink-soft">{shortWhen(fn.startsAt)}</p>
          </div>
          <p>
            <span className="font-display text-[2rem] leading-none tabular-nums text-kumkum">{n(f.expected)}</span>{" "}
            <span className="text-sm text-ink-soft">expected</span>
          </p>
          <p className="text-sm text-ink-soft">
            <strong className="text-ink">{n(f.confirmedHeads)}</strong> said yes · <strong className="text-ink">{oneDecimal(f.pendingPeople)}</strong> still to
            reply
          </p>
          <span className="badge badge-yes">{food(fn, f)}</span>
        </section>
      ))}
    </div>
  );
}
