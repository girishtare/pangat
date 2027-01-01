import Link from "next/link";
import { RefreshOnSave } from "../../../../ui/tabSync";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, CircleCheck, Download, Search, Settings, TriangleAlert, Users } from "lucide-react";
import { LiveSearch } from "../../../../ui/LiveSearch";
import { ListPager } from "../../../../ui/ListPager";
import { hostGate } from "@/lib/host";
import { householdWhatsApp } from "@/lib/hostMessages";
import { parseSort, sortGuests, type GuestSort, type SortDir } from "@/lib/guestSort";
import { canNameMatch, canSeeLookup } from "@/lib/lookup";
import { displayPhone } from "@/lib/outreach";
import { publicBaseUrl } from "@/lib/site";
import { listPendingLookups, loadNudges } from "@/lib/store/admin";
import { listGuests, loadDashboard } from "@/lib/store/supabase";
import { shortStamp } from "@/lib/when";
import { Alert, EmptyState, PageHeader, ReplyBadge, SideBadge } from "../../../../ui/kit";
import { EventShell, GateMessage } from "../../../HostChrome";
import AddFromContacts from "./AddFromContacts";
import AddHouseholdForm from "./AddHouseholdForm";
import ImportForm from "./ImportForm";
import InviteSent from "./InviteSent";
import { allSent } from "@/lib/invites";
import PrintRequest from "./PrintRequest";
import CardDownload from "./CardDownload";
import { FunctionIcon } from "../../../../ui/FunctionIcon";
import PopupButton from "../../../../ui/PopupButton";
import LookupQueue, { type LookupItem } from "./LookupQueue";
import PartyGuestList, { type PartyQuery } from "./PartyGuestList";

export const dynamic = "force-dynamic";

const PER_PAGE = 50;

export default async function GuestList({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PartyQuery & { invite?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  // Sorted by household name unless another column is chosen (owner, 12 Nov).
  const parsed = parseSort(sp.sort, sp.dir);
  const sort: GuestSort = parsed.sort ?? "name";
  const dir = parsed.dir;
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="Guest list" />;

  const { host } = gate;
  const [guests, lookups, base] = await Promise.all([
    listGuests(host.client, host.event.id),
    listPendingLookups(host.event.id),
    publicBaseUrl(),
  ]);
  const lookupItems: LookupItem[] = lookups
    .filter((r) => canSeeLookup(host.side, r.opened.side, r.matched?.side ?? null))
    .map((r) => {
      const openedVisible = !host.side || r.opened.side === host.side;
      const match: LookupItem["match"] = !r.matched
        ? { kind: "none" }
        : r.matched.id === r.opened.id
          ? { kind: "same" }
          : !canNameMatch(host.side, r.matched.side)
            ? { kind: "hidden" }
            : { kind: "named", id: r.matched.id, name: r.matched.nameEn, sendHref: householdWhatsApp(host, base, r.matched, "invite") };
      return {
        id: r.id,
        when: shortStamp(r.createdAt),
        mobile: displayPhone(r.mobile) ?? r.mobile,
        opened: openedVisible ? { id: r.opened.id, name: r.opened.nameEn } : { id: null, name: "a household on the other side" },
        match,
      };
    });
  // Events other than weddings have their own list.
  if (host.event.kind !== "wedding") {
    const [data, nudges] = await Promise.all([loadDashboard(host.client, slug), loadNudges(host.event.id)]);
    return (
      <EventShell host={host} current="guests">
        <div id="wrong-link" className="scroll-mt-24">
          <LookupQueue slug={slug} items={lookupItems} />
        </div>
        <PartyGuestList
          host={host}
          guests={guests}
          facts={data?.facts ?? []}
          invitedOn={new Set([...nudges].filter(([, v]) => v.invite).map(([id]) => id))}
          query={sp}
        />
      </EventShell>
    );
  }
  const noMobile = guests.filter((g) => !g.mobile).length;
  const noMarathi = guests.filter((g) => !g.nameMr).length;
  // Invitation sent, ticked by hand (owner, 12 Nov). ?invite=not shows the ones still to send.
  // Invitation mode (owner, 14 Nov): sent = every chosen mode ticked.
  const notSent = guests.filter((g) => !allSent(g.invite)).length;
  const byCard = guests.filter((g) => g.invite.card);
  const byWa = guests.filter((g) => g.invite.wa);
  const fmt = (x: number) => x.toLocaleString("en-IN");
  const sentSummary = `Card ${fmt(byCard.filter((g) => g.invite.cardSent).length)} of ${fmt(byCard.length)} sent · WhatsApp ${fmt(byWa.filter((g) => g.invite.waSent).length)} of ${fmt(byWa.length)}`;
  const onlyNotSent = sp.invite === "not";
  const qLower = q.toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const found = q
    ? guests.filter(
        (g) =>
          g.nameEn.toLowerCase().includes(qLower) ||
          (g.nameMr ?? "").includes(q) ||
          (g.location ?? "").toLowerCase().includes(qLower) ||
          (g.location ? (host.event.placeNamesMr[g.location] ?? "") : "").includes(q.trim()) ||
          (g.notes ?? "").toLowerCase().includes(qLower) ||
          g.shortCode === q.toUpperCase() ||
          (qDigits.length >= 4 && (g.mobile ?? "").includes(qDigits)),
      )
    : guests;
  const shown = sortGuests(onlyNotSent ? found.filter((g) => !allSent(g.invite)) : found, sort, dir);
  // 50 households a page (owner, 12 Nov: speed; the list grows to about 400).
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const pageNo = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const pageRows = shown.slice((pageNo - 1) * PER_PAGE, pageNo * PER_PAGE);
  // Each household's patrika can be downloaded once the owner has made the named cards (owner, 5 Dec).
  const namedCards = Object.keys(host.event.cardNameLayout).length > 0;
  const pageHref = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (onlyNotSent) qs.set("invite", "not");
    if (sort !== "name") qs.set("sort", sort);
    if (dir !== "asc") qs.set("dir", dir);
    if (p > 1) qs.set("page", String(p));
    const str = qs.toString();
    return str ? `/host/e/${slug}/guests?${str}` : `/host/e/${slug}/guests`;
  };
  const pager = (where: "top" | "bottom") =>
    pages > 1 ? (
      <ListPager
        at={pageNo}
        pages={pages}
        first={(pageNo - 1) * PER_PAGE + 1}
        last={Math.min(shown.length, pageNo * PER_PAGE)}
        total={shown.length}
        prevHref={pageNo > 1 ? pageHref(pageNo - 1) : null}
        nextHref={pageNo < pages ? pageHref(pageNo + 1) : null}
        where={where}
      />
    ) : null;
  const link = (id: string) => `/host/e/${slug}/guests/${id}`;
  // Replied with more people than the card's cap (the cap is a guide; guests aren't stopped).
  const overCap = (g: (typeof guests)[number]) => g.softCap !== null && g.maxHeads > g.softCap;
  const overCount = guests.filter(overCap).length;
  // Links that sort by a column: first click ascending, second click descending; the search stays.
  const sortHref = (col: GuestSort) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (onlyNotSent) qs.set("invite", "not");
    qs.set("sort", col);
    qs.set("dir", sort === col && dir === "asc" ? "desc" : "asc");
    return `/host/e/${slug}/guests?${qs}`;
  };
  // A column may show two things: its header then has a sort link for each.
  const th = (...cols: [GuestSort, string][]) => (
    <th aria-sort={cols.some(([c]) => c === sort) ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <span className="inline-flex flex-wrap items-center justify-center gap-x-2">
        {cols.map(([col, label]) => (
          <SortLink key={col} label={label} active={sort === col} dir={dir} href={sortHref(col)} />
        ))}
      </span>
    </th>
  );
  // In date order, like the functions themselves: each function's icon (owner, 14 Nov), named for screen readers and on hover.
  const invitedTo = (ids: string[]) => (
    <span className="inline-flex flex-wrap items-center justify-center gap-1.5 text-kumkum">
      {host.functions
        .filter((f) => ids.includes(f.id))
        .map((f) =>
          f.icon ? (
            <span key={f.id} title={f.name.en} className="inline-flex">
              <FunctionIcon icon={f.icon} label={f.name.en} />
            </span>
          ) : (
            <span key={f.id} className="text-sm text-ink">
              {f.name.en}
            </span>
          ),
        )}
    </span>
  );
  // What each icon stands for, above the list.
  const legend = host.functions.some((f) => f.icon) ? (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-line bg-sand-soft px-3.5 py-2 text-sm">
      <span className="font-semibold text-ink-soft">Invited to:</span>
      {host.functions.map((f) => (
        <span key={f.id} className="inline-flex items-center gap-1.5">
          <span className="text-kumkum">
            <FunctionIcon icon={f.icon} className="h-[18px] w-[18px]" />
          </span>
          {f.name.en}
        </span>
      ))}
    </p>
  ) : null;

  const bySide = { bride: guests.filter((g) => g.side === "bride").length, groom: guests.filter((g) => g.side === "groom").length };
  const n = (v: number) => v.toLocaleString("en-IN");
  const canAdd = host.functions.length > 0;

  return (
    <EventShell host={host} current="guests">
      {/* A household saved in its own tab refreshes this list (owner, 19 Nov). */}
      <RefreshOnSave slug={slug} />
      <PageHeader
        title="Guest list"
        subtitle="One household = one printed card = one link, one QR code and one short code."
        actions={
          canAdd ? (
            <>
              <PopupButton label="Import from Excel" title="Import from Excel" className="btn btn-secondary">
                <ImportForm slug={slug} englishOnly={!host.event.secondLang} />
                <p className="hint mt-4">
                  Columns, in the order of Add one household: <b>Name</b>,{host.event.secondLang ? " Marathi name," : ""}{host.side ? "" : " Side,"} Country code, Mobile, Location,{host.event.secondLang ? " Language," : ""} Send the invitation by, a Yes column for each function, Guest Count, Comments / Notes. Households already on
                  the list are skipped, so the same file can be uploaded again after adding rows. If you corrected a household&apos;s name or
                  mobile here, correct it in your file too: otherwise it may be added a second time, with a new QR code that isn&apos;t on their slip.
                </p>
              </PopupButton>
              {guests.length > 0 && (
                // The whole list (every page, no filter), with each function's reply (owner, 14 Nov).
                <a href={`/host/e/${slug}/guests/export`} className="btn btn-secondary" download>
                  <Download className="h-5 w-5" aria-hidden="true" />
                  Export to Excel
                </a>
              )}
              <AddFromContacts
                slug={slug}
                functions={host.functions.map((f) => ({ id: f.id, name: f.name.en }))}
                isOwner={host.canManage}
                placing={{ kind: "sides", side: host.side }}
              />
              <PopupButton label="+ Add a household" title="Add one household" wide>
                <AddHouseholdForm
                  slug={slug}
                  hostSide={host.side}
                  functions={host.functions.map((f) => ({ id: f.id, name: f.name.en }))}
                  places={[...new Set(guests.map((g) => (g.location ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))}
                  placesMr={host.event.placeNamesMr}
                  isOwner={host.canManage}
                />
              </PopupButton>
            </>
          ) : undefined
        }
      />

      <div id="wrong-link" className="scroll-mt-24">
        <LookupQueue slug={slug} items={lookupItems} />
      </div>

      {/* Two columns on phones too (owner, 12 Nov). With three cards, the total spans the row on phones so none sits alone. */}
      <div className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${overCount ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <CountCard
          className={overCount ? "max-sm:col-span-2" : ""}
          value={n(guests.length)}
          label="Households"
          sub={host.side ? undefined : `${n(bySide.bride)} bride's side · ${n(bySide.groom)} groom's side`}
        />
        {/* Nothing missing: an all-clear instead of "0 have no …", which read like a problem (owner, 12 Nov). */}
        {guests.length > 0 && noMobile === 0 ? (
          <CountCard ok label={guests.length === 1 ? "It has a mobile" : `All ${n(guests.length)} have a mobile`} sub="Each can get its WhatsApp link" />
        ) : (
          <CountCard value={n(noMobile)} label={noMobile === 1 ? "has no mobile" : "have no mobile"} sub="They can only reply by QR or phone" />
        )}
        {!host.event.secondLang ? null : guests.length > 0 && noMarathi === 0 ? (
          <CountCard ok label={guests.length === 1 ? "It has a Marathi name" : `All ${n(guests.length)} have a Marathi name`} sub="Their slips show it" />
        ) : (
          <CountCard value={n(noMarathi)} label={noMarathi === 1 ? "has no Marathi name" : "have no Marathi name"} sub="Their slip shows the English name" />
        )}
        {guests.length > 0 && notSent === 0 ? (
          <CountCard
            ok
            label={guests.length === 1 ? "Invitation sent" : `All ${n(guests.length)} invitations sent`}
            sub={sentSummary}
          />
        ) : (
          <Link href={`/host/e/${slug}/guests?invite=not`} className="block rounded-[1.25rem] hover:opacity-90">
            <CountCard
              value={n(notSent)}
              label={notSent === 1 ? "invitation not sent" : "invitations not sent"}
              sub={sentSummary}
            />
          </Link>
        )}
        {overCount > 0 && (
          <Link href={`/host/e/${slug}/guests?sort=cap&dir=desc`} className="block rounded-[1.25rem] hover:opacity-90">
            <CountCard value={n(overCount)} label="over their guest count" sub="Replied with more people than the card allows. Check with them." warn />
          </Link>
        )}
      </div>

      {!canAdd ? (
        <div className="mt-6">
          <Alert tone="warn">
            Add the event&apos;s functions in{" "}
            {host.canManage ? (
              <Link href={`/host/e/${slug}/settings`} className="font-semibold underline">
                Event settings
              </Link>
            ) : (
              "Event settings (the owner can do this)"
            )}{" "}
            before adding guests.
          </Alert>
        </div>
      ) : null}

      <section className="mt-6" aria-labelledby="households">
        <h2 id="households" className="sr-only">
          Households
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LiveSearch
            className="w-full sm:w-auto sm:min-w-[26rem]"
            label="Find a household by name, mobile, code, location or notes"
            placeholder="Search name, mobile, code, place"
          />
          {shown.length > 0 && legend}
        </div>
        {onlyNotSent && (
          <p className="mt-2 text-sm">
            Showing households whose invitation isn&apos;t marked sent.{" "}
            <Link href={q ? `/host/e/${slug}/guests?q=${encodeURIComponent(q)}` : `/host/e/${slug}/guests`} className="font-semibold text-kumkum underline">
              Show all
            </Link>
          </p>
        )}
        {q && (
          <p className="mt-2 text-sm">
            {found.length} of {guests.length} households match &quot;{q}&quot;.{" "}
            <Link href={`/host/e/${slug}/guests`} className="font-semibold text-kumkum underline">
              Show all
            </Link>
          </p>
        )}

        {shown.length === 0 ? (
          <div className="mt-4">
            {q ? (
              <EmptyState icon={Search} title="No household matches">
                Try part of the name, the last digits of the mobile, the six-letter code, or a place.
              </EmptyState>
            ) : host.functions.length === 0 ? (
              <EmptyState icon={Settings} title="No households yet" />
            ) : (
              <EmptyState icon={Users} title="No households yet">
                Add one above, or import the whole list from Excel.
              </EmptyState>
            )}
          </div>
        ) : (
          <>
            {pager("top")}
            <div className="table-scroll card mt-4 hidden lg:block">
              <table className="table-p min-w-[960px]">
                <thead>
                  <tr>
                    {th(["name", "Household"], ["side", "Side"])}
                    {th(["mobile", "Mobile"], ["code", "Code"])}
                    {th(["location", "Location"])}
                    {th(["invited", "Invited to"])}
                    {th(["replied", "Replied"], ["cap", "Guest Count"])}
                    {th(["sent", "Invitation mode"])}
                    <th>Print slips</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((g) => (
                    <tr key={g.id}>
                      <td className="max-w-[16rem]">
                        <span className="inline-flex items-start gap-1">
                          <Link href={link(g.id)} target="_blank" className="wrap-names font-semibold text-kumkum underline-offset-2 hover:underline">
                            {g.nameEn}
                          </Link>
                          {namedCards && <CardDownload slug={slug} id={g.id} name={g.nameEn} compact />}
                        </span>
                        {g.nameMr ? (
                          <div lang="mr" className="wrap-names text-sm text-ink-soft">
                            {g.nameMr}
                          </div>
                        ) : (
                          <div data-mr className="text-sm text-haldi-deep">No Marathi name</div>
                        )}
                        <div className="mt-1">
                          <SideBadge side={g.side} />
                        </div>
                        {g.notes && (
                          <div className="mt-0.5 line-clamp-1 text-sm italic text-ink-soft" title={g.notes}>
                            Note: {g.notes}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        <span className="block text-[0.8125rem]">
                          {g.mobile ? displayPhone(g.mobile) : <span className="font-sans font-semibold text-haldi-deep">No mobile</span>}
                        </span>
                        <span className="block tracking-[0.12em] text-ink-soft">{g.shortCode}</span>
                      </td>
                      <td className="max-w-[11rem] text-sm">
                        {g.location ?? <span className="text-ink-soft">—</span>}
                        {/* The place in Marathi, from Places in Marathi (owner, 19 Nov). */}
                        {g.location && host.event.placeNamesMr[g.location] && (
                          <span lang="mr" className="block text-ink-soft">
                            {host.event.placeNamesMr[g.location]}
                          </span>
                        )}
                      </td>
                      <td className="text-sm">{invitedTo(g.functionIds)}</td>
                      <td>
                        <ReplyBadge replied={g.replied.length} invited={g.functionIds.length} />
                        {g.softCap !== null && (
                          <span className="mt-1 block whitespace-nowrap text-sm text-ink-soft">
                            Guest Count {g.softCap}
                            {overCap(g) && <OverCap heads={g.maxHeads} />}
                          </span>
                        )}
                      </td>
                      <td>
                        <InviteSent slug={slug} id={g.id} name={g.nameEn} modes={g.invite} />
                      </td>
                      <td>
                        {/* No slip for a WhatsApp-only invitation (owner, 14 Nov). */}
                        {g.invite.card ? (
                          <PrintRequest slug={slug} id={g.id} name={g.nameEn} onList={g.printRequested} />
                        ) : (
                          <span className="text-ink-soft" title="WhatsApp only: no printed slip">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Phones: the same sorting as the table headers, as a menu. */}
            <form action={`/host/e/${slug}/guests`} className="mt-4 flex items-end gap-2 lg:hidden">
              {q && <input type="hidden" name="q" value={q} />}
              {onlyNotSent && <input type="hidden" name="invite" value="not" />}
              <label className="block flex-1">
                <span className="label">Sort by</span>
                <select name="sort" defaultValue={sort} className="input">
                  <option value="name">Household name</option>
                  <option value="cap">Guest Count</option>
                  <option value="side">Side</option>
                  <option value="mobile">Mobile</option>
                  <option value="location">Location</option>
                  <option value="code">Code</option>
                  <option value="invited">Functions invited to</option>
                  <option value="replied">Replied</option>
                  <option value="sent">Invitation mode (sent)</option>
                </select>
              </label>
              <label className="block w-32">
                <span className="sr-only">Direction</span>
                <select name="dir" defaultValue={dir} className="input">
                  <option value="asc">A → Z, low → high</option>
                  <option value="desc">Z → A, high → low</option>
                </select>
              </label>
              <button type="submit" className="btn btn-secondary">
                Sort
              </button>
            </form>
            <ul className="mt-3 space-y-3 lg:hidden">
              {pageRows.map((g) => (
                <li key={g.id} className="card overflow-hidden">
                  <Link href={link(g.id)} target="_blank" className="block p-4 hover:bg-sand-soft">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="wrap-names font-semibold text-kumkum">{g.nameEn}</p>
                        {g.nameMr ? (
                          <p lang="mr" className="wrap-names text-sm text-ink-soft">
                            {g.nameMr}
                          </p>
                        ) : (
                          <p data-mr className="text-sm text-haldi-deep">No Marathi name</p>
                        )}
                      </div>
                      <span className="flex shrink-0 items-center gap-1">
                        <ReplyBadge replied={g.replied.length} invited={g.functionIds.length} />
                        <ChevronRight className="h-5 w-5 text-ink-soft" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <SideBadge side={g.side} />
                      <span className="sr-only">Invited to</span>
                      {invitedTo(g.functionIds)}
                      {g.softCap !== null && (
                        <span className="text-ink-soft">
                          Guest Count {g.softCap}
                          {overCap(g) && <OverCap heads={g.maxHeads} />}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 border-t border-line pt-2.5">
                      <p className="font-mono text-sm">{g.mobile ? displayPhone(g.mobile) : <span className="font-semibold text-haldi-deep">No mobile</span>}</p>
                      <p className="wrap-names text-sm text-ink-soft">
                        {g.location && (
                          <>
                            {g.location}
                            {host.event.placeNamesMr[g.location] && <span lang="mr"> ({host.event.placeNamesMr[g.location]})</span>}
                            {" · "}
                          </>
                        )}
                        Code <span className="font-mono tracking-[0.12em] text-ink">{g.shortCode}</span>
                      </p>
                      {g.notes && <p className="mt-1 line-clamp-2 text-sm italic text-ink-soft">Note: {g.notes}</p>}
                    </div>
                  </Link>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-1.5">
                    <InviteSent slug={slug} id={g.id} name={g.nameEn} modes={g.invite} />
                    {g.invite.card && (
                      <span className="inline-flex items-center gap-1 text-sm text-ink-soft">
                        Print slip
                        <PrintRequest slug={slug} id={g.id} name={g.nameEn} onList={g.printRequested} />
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {pager("bottom")}
            <p className="hint mt-3">
              {pages > 1
                ? `Showing ${n((pageNo - 1) * PER_PAGE + 1)}–${n(Math.min(shown.length, pageNo * PER_PAGE))} of ${n(shown.length)}${q ? ` found (${n(guests.length)} in all)` : ""}`
                : `Showing ${n(shown.length)} of ${n(guests.length)}`}{" "}
              · each name opens the household page.
            </p>
          </>
        )}
      </section>
    </EventShell>
  );
}

function CountCard({
  value,
  label,
  sub,
  warn = false,
  ok = false,
  className = "",
}: {
  /** The number; left out for an all-clear card (`ok`), which shows a tick instead. */
  value?: string;
  label: string;
  sub?: string;
  warn?: boolean;
  ok?: boolean;
  className?: string;
}) {
  return (
    <div className={`card flex h-full flex-col px-3.5 py-3 sm:px-[18px] sm:py-4 ${warn ? "border-danger/50" : ""} ${className}`}>
      {/* The words come first; an all-clear shows a tick where the figure would be. */}
      <p className="text-sm font-semibold leading-snug text-ink-soft first-letter:uppercase">{label}</p>
      {ok ? (
        <CircleCheck className="mt-1.5 h-7 w-7 text-leaf" aria-hidden="true" />
      ) : (
        <p className={`mt-1 font-display text-[1.75rem] leading-tight tabular-nums ${warn ? "text-danger" : "text-ink"}`}>{value}</p>
      )}
      {sub && <p className="mt-0.5 text-xs text-ink-soft">{sub}</p>}
    </div>
  );
}

/** A sort link in a column header (a plain link, so it works without JavaScript). */
function SortLink({ label, active, dir, href }: { label: string; active: boolean; dir: SortDir; href: string }) {
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1 hover:text-kumkum ${active ? "text-kumkum" : ""}`}
      title={`Sort by ${label.toLowerCase()}`}
    >
      {label}
      <Icon className={`h-4 w-4 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
    </Link>
  );
}

/** Replied with more people than the cap. */
function OverCap({ heads }: { heads: number }) {
  return (
    <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger-ink">
      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
      {heads} replied
    </span>
  );
}
