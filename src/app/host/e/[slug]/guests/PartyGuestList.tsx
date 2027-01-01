import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Download, Search, TriangleAlert, Users } from "lucide-react";
import { parseSort, sortGuests, type GuestSort, type SortDir } from "@/lib/guestSort";
import type { HostContext } from "@/lib/host";
import { entryWords } from "@/lib/inviteFor";
import { formatDay } from "@/lib/i18n";
import { displayPhone } from "@/lib/outreach";
import type { GuestRow } from "@/lib/store/supabase";
import type { InviteFact } from "@/lib/types";
import { EmptyState, PageHeader, ReplyBadge } from "../../../../ui/kit";
import { LiveSearch } from "../../../../ui/LiveSearch";
import { ListPager } from "../../../../ui/ListPager";
import PopupButton, { OpenPopup } from "../../../../ui/PopupButton";
import { RefreshOnSave } from "../../../../ui/tabSync";
import AddFromContacts from "./AddFromContacts";
import { hasFriends } from "@/lib/friends";
import AddHouseholdForm from "./AddHouseholdForm";
import ImportForm from "./ImportForm";
import InviteSent from "./InviteSent";

const PER_PAGE = 50;
const n = (v: number) => v.toLocaleString("en-IN");

export type PartyQuery = { q?: string; sort?: string; dir?: string; page?: string; show?: string; group?: string };
type Show = "invite" | "waiting" | "over" | "nomobile";
/** A row as sorted: its group's name stands where a wedding's side would. */
type Row = Omit<GuestRow, "side"> & { side: string };

/** The guest list of an event that isn't a wedding: groups instead of sides, no slips or cards. */
export default function PartyGuestList({
  host,
  guests,
  facts,
  invitedOn,
  query,
}: {
  host: HostContext;
  guests: GuestRow[];
  /** Each family's reply per function. */
  facts: InviteFact[];
  /** Families with an invitation recorded as sent from here. */
  invitedOn: Set<string>;
  query: PartyQuery;
}) {
  const slug = host.event.slug;
  const root = `/host/e/${slug}/guests`;
  const groups = host.event.groups;
  const trip = host.event.kind === "trip";
  const person = host.event.kind === "get_together" || trip;
  // Only the person invited: every entry is one guest, and there are no guest counts.
  const one = host.event.inviteFor === "person";
  const [entry, entries] = entryWords(one);
  const q = (query.q ?? "").trim().slice(0, 60);
  const parsed = parseSort(query.sort, query.dir);
  const sort: GuestSort = parsed.sort ?? "name";
  const dir = parsed.dir;
  const show = (["invite", "waiting", "over", "nomobile"] as const).find((s) => s === query.show) ?? null;
  const group = groups.find((g) => g.id === query.group)?.id ?? null;

  const fact = new Map(facts.map((f) => [`${f.householdId} ${f.functionId}`, f]));
  const groupName = (id: string | null | undefined) => groups.find((g) => g.id === id)?.name.en ?? "";
  const invited = (g: GuestRow | Row) => g.invite.waSent || invitedOn.has(g.id);
  const tests: Record<Show, (g: GuestRow | Row) => boolean> = {
    invite: (g) => !!g.mobile && !invited(g) && g.replied.length === 0,
    waiting: (g) => g.replied.length < g.functionIds.length,
    over: (g) => !one && g.softCap !== null && g.maxHeads > g.softCap,
    nomobile: (g) => !g.mobile,
  };

  const qLower = q.toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const found = guests.filter(
    (g) =>
      !q ||
      g.nameEn.toLowerCase().includes(qLower) ||
      (g.nameMr ?? "").includes(q) ||
      (g.location ?? "").toLowerCase().includes(qLower) ||
      (g.notes ?? "").toLowerCase().includes(qLower) ||
      g.shortCode === q.toUpperCase() ||
      (qDigits.length >= 4 && (g.mobile ?? "").includes(qDigits)),
  );
  const filtered = found.filter((g) => (!group || g.groupId === group) && (!show || tests[show](g)));
  // The group sorts where a wedding's side would.
  const shown = sortGuests(
    filtered.map((g) => ({ ...g, side: groupName(g.groupId) })),
    sort,
    dir,
  );
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const pageNo = Math.min(pages, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const rows = shown.slice((pageNo - 1) * PER_PAGE, pageNo * PER_PAGE);

  /** A link to this list with some of its settings changed (back to page 1). */
  const href = (change: Partial<PartyQuery>) => {
    const next = { q, sort: sort === "name" ? "" : sort, dir: dir === "asc" ? "" : dir, show: show ?? "", group: group ?? "", ...change };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => !!v) as [string, string][]).toString();
    return qs ? `${root}?${qs}` : root;
  };
  const pager = (where: "top" | "bottom") =>
    pages > 1 ? (
      <ListPager
        at={pageNo}
        pages={pages}
        first={(pageNo - 1) * PER_PAGE + 1}
        last={Math.min(shown.length, pageNo * PER_PAGE)}
        total={shown.length}
        prevHref={pageNo > 1 ? href({ page: String(pageNo - 1) }) : null}
        nextHref={pageNo < pages ? href({ page: String(pageNo + 1) }) : null}
        where={where}
      />
    ) : null;

  const replied = guests.filter((g) => g.replied.length > 0).length;
  const closed = Date.now() > new Date(host.event.cutoffAt).getTime();
  const functions = host.functions;
  const several = functions.length > 1;

  const coming = (g: Row, functionId: string) => {
    if (!g.functionIds.includes(functionId)) return <span className="text-ink-soft">Not invited</span>;
    const f = fact.get(`${g.id} ${functionId}`);
    if (!f || f.status === "pending") return <span className="badge badge-no">Waiting</span>;
    if (f.status === "no") return <span className="text-ink-soft">Can&apos;t come</span>;
    const fn = functions.find((x) => x.id === functionId)!;
    const food = !fn.catered ? null : fn.vegOnly || f.nonveg === 0 ? (one ? "Veg" : "All veg") : one ? "Non-veg" : `${f.nonveg} non-veg`;
    return (
      <span className="block">
        <strong className="text-kumkum">{one ? "Coming" : f.heads}</strong>
        {food && <span className="block text-sm text-ink-soft">{food}</span>}
      </span>
    );
  };
  const sent = (g: Row) =>
    g.mobile ? (
      <InviteSent slug={slug} id={g.id} name={g.nameEn} modes={{ ...g.invite, card: false, wa: true }} />
    ) : (
      <span className="text-sm text-ink-soft">By hand</span>
    );
  const guestCount = (g: Row) =>
    g.softCap === null ? (
      <span className="text-ink-soft">—</span>
    ) : (
      <span className="whitespace-nowrap">
        {g.softCap}
        {tests.over(g) && (
          <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger-ink">
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {g.maxHeads} replied
          </span>
        )}
      </span>
    );
  const th = (col: GuestSort, label: string) => (
    <th aria-sort={col === sort ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <SortLink label={label} active={sort === col} dir={dir} href={href({ sort: col, dir: sort === col && dir === "asc" ? "desc" : "asc" })} />
    </th>
  );

  // Every family is invited to all of a trip, so there is nothing to choose.
  const choices = (trip ? functions.slice(0, 1) : functions).map((f) => ({ id: f.id, name: f.name.en }));
  const addLabel = person ? "+ Add a guest" : "+ Add a family";
  const add = functions.length > 0 && (
    <PopupButton label={addLabel} title={one ? "Add a guest" : person ? "Add a family or person" : "Add a family"} wide>
      <AddHouseholdForm
        slug={slug}
        hostSide={null}
        functions={choices}
        places={[...new Set(guests.map((g) => (g.location ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))}
        placesMr={host.event.placeNamesMr}
        isOwner={host.canManage}
        party={{ groups: groups.map((g) => ({ id: g.id, name: g.name.en })), person, one, email: hasFriends(host.event.kind) }}
      />
    </PopupButton>
  );

  const fromContacts = functions.length > 0 && (
    <AddFromContacts
      slug={slug}
      functions={choices}
      isOwner={host.canManage}
      one={one}
      placing={person ? null : { kind: "groups", groups: groups.map((g) => ({ id: g.id, name: g.name.en })) }}
    />
  );
  const importing = functions.length > 0 && (
    <PopupButton label="Import from Excel" title="Import from Excel" className="btn btn-secondary" id="import-families">
      <ImportForm slug={slug} englishOnly={!host.event.secondLang} party={{ groups: groups.map((g) => g.name.en), isOwner: host.canManage, several: several && !trip, one }} />
      <p className="hint mt-4">{one ? "Guests" : "Families"} already on the list are skipped, so the same file can be uploaded again after adding rows.</p>
    </PopupButton>
  );
  const panel = (question: string, button: ReactNode) => (
    <div className="card flex flex-col items-start gap-3 p-4">
      <p className="font-semibold">{question}</p>
      {button}
    </div>
  );

  const boxes: { key: Show; label: string; hint: string }[] = [
    { key: "invite", label: "Not invited yet", hint: "Send on WhatsApp" },
    { key: "waiting", label: "Still to reply", hint: "Remind them" },
    ...(one ? [] : [{ key: "over" as const, label: "More than invited", hint: "Check with them" }]),
    { key: "nomobile", label: "No mobile", hint: "Add one to send a link" },
  ];

  return (
    <>
      <RefreshOnSave slug={slug} />
      <PageHeader
        title="Guest list"
        subtitle={
          guests.length
            ? `${n(replied)} of ${n(guests.length)} ${guests.length === 1 ? `${entry} has` : `${entries} have`} replied. Replies ${closed ? "closed" : "close"} on ${formatDay(host.event.cutoffAt, "en")}.${host.event.inviteFor ? ` Each invitation is for ${one ? "one person" : "the whole family"}.` : ""}`
            : `One entry per ${one ? "person" : "family"}. Each gets its own link and short code.`
        }
        actions={
          add ? (
            <>
              {importing}
              {guests.length > 0 && (
                <a href={`${root}/export`} className="btn btn-secondary" download>
                  <Download className="h-5 w-5" aria-hidden="true" />
                  Export to Excel
                </a>
              )}
              {fromContacts}
              {add}
            </>
          ) : undefined
        }
      />

      {guests.length === 0 ? (
        <>
          <EmptyState icon={Users} title="Who are you inviting?">
            Add one entry per {one ? "person" : "family"}. Each gets its own link and short code.
          </EmptyState>
          {functions.length > 0 && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {panel(
                "Have a list already?",
                <a href={`${root}/template`} className="btn btn-secondary" download>
                  Download the sheet
                </a>,
              )}
              {panel(
                "Copying from somewhere?",
                <OpenPopup id="import-families" className="btn btn-secondary">
                  Paste a list
                </OpenPopup>,
              )}
              {host.canManage &&
                panel(
                  "Someone helping?",
                  <Link href={`/host/e/${slug}/settings`} className="btn btn-secondary">
                    Invite a co-owner
                  </Link>,
                )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${one ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
            {boxes.map((b) => {
              const active = show === b.key;
              return (
                <Link
                  key={b.key}
                  href={href({ show: active ? "" : b.key })}
                  aria-current={active ? "true" : undefined}
                  className={`card flex h-full flex-col px-3.5 py-3 hover:bg-sand-soft sm:px-[18px] sm:py-4 ${active ? "border-kumkum ring-1 ring-kumkum" : ""}`}
                >
                  <span className="text-sm font-semibold text-ink-soft">{b.label}</span>
                  <span className="mt-1 font-display text-[1.75rem] leading-tight tabular-nums text-ink">{n(guests.filter(tests[b.key]).length)}</span>
                  <span className="mt-0.5 text-xs text-ink-soft">{active ? "Showing these. Tap to clear" : b.hint}</span>
                </Link>
              );
            })}
          </div>

          <section className="mt-6" aria-label={one ? "Guests" : "Families"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <LiveSearch className="w-full sm:w-auto sm:min-w-[26rem]" label={`Find a ${entry} by name, mobile, code, place or notes`} placeholder="Search name, mobile, code, place" />
              {groups.length > 0 && (
                <nav aria-label="Group" className="flex w-full flex-wrap gap-1 rounded-xl border border-line bg-sand-soft p-1 sm:w-auto">
                  {[{ id: "", label: "All", count: found.length }, ...groups.map((g) => ({ id: g.id, label: g.name.en, count: found.filter((x) => x.groupId === g.id).length }))].map(
                    (g) => (
                      <Link
                        key={g.id || "all"}
                        href={href({ group: g.id })}
                        aria-current={g.id === (group ?? "") ? "true" : undefined}
                        className={`flex min-h-10 flex-1 items-center whitespace-nowrap justify-center rounded-lg px-3.5 text-sm font-semibold sm:flex-none ${
                          g.id === (group ?? "") ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                        }`}
                      >
                        {g.label} {n(g.count)}
                      </Link>
                    ),
                  )}
                </nav>
              )}
            </div>

            {shown.length === 0 ? (
              <div className="mt-4">
                <EmptyState icon={Search} title="Nobody matches.">
                  <Link href={root} className="font-semibold text-kumkum underline">
                    Show everyone
                  </Link>
                </EmptyState>
              </div>
            ) : (
              <>
                {pager("top")}
                <div className="table-scroll card mt-4 hidden lg:block">
                  <table className="table-p min-w-[860px]">
                    <thead>
                      <tr>
                        {th("name", one ? "Guest" : "Family")}
                        {!one && th("cap", "Guest count")}
                        {groups.length > 0 && th("side", "Group")}
                        {th("mobile", "Mobile")}
                        {th("location", "Location")}
                        {th("code", "Code")}
                        {several ? functions.map((f) => <th key={f.id}>{f.name.en}</th>) : th("replied", "Coming")}
                        {th("sent", "WhatsApp sent")}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((g) => (
                        <tr key={g.id}>
                          <td className="max-w-[16rem]">
                            <Link href={`${root}/${g.id}`} target="_blank" className="wrap-names font-semibold text-kumkum underline-offset-2 hover:underline">
                              {g.nameEn}
                            </Link>
                            {g.nameMr && (
                              <div lang={host.event.secondLang ?? "mr"} className="wrap-names text-sm text-ink-soft">
                                {g.nameMr}
                              </div>
                            )}
                            {g.notes && (
                              <div className="mt-0.5 line-clamp-1 text-sm italic text-ink-soft" title={g.notes}>
                                Note: {g.notes}
                              </div>
                            )}
                          </td>
                          {!one && <td>{guestCount(g)}</td>}
                          {groups.length > 0 && <td className="text-sm">{g.side || <span className="text-ink-soft">—</span>}</td>}
                          <td className="whitespace-nowrap font-mono text-[0.8125rem]">
                            {g.mobile ? displayPhone(g.mobile) : <span className="font-sans font-semibold text-haldi-deep">No mobile</span>}
                          </td>
                          <td className="max-w-[11rem] text-sm">{g.location ?? <span className="text-ink-soft">—</span>}</td>
                          <td className="font-mono tracking-[0.12em] text-ink-soft">{g.shortCode}</td>
                          {functions.map((f) => (
                            <td key={f.id}>{coming(g, f.id)}</td>
                          ))}
                          <td>{sent(g)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Phones: sorting as a menu, then a card per family. */}
                <form action={root} className="mt-4 flex items-end gap-2 lg:hidden">
                  {q && <input type="hidden" name="q" value={q} />}
                  {show && <input type="hidden" name="show" value={show} />}
                  {group && <input type="hidden" name="group" value={group} />}
                  <label className="block flex-1">
                    <span className="label">Sort by</span>
                    <select name="sort" defaultValue={sort} className="input">
                      <option value="name">Name</option>
                      {!one && <option value="cap">Guest count</option>}
                      {groups.length > 0 && <option value="side">Group</option>}
                      <option value="mobile">Mobile</option>
                      <option value="location">Location</option>
                      <option value="code">Code</option>
                      <option value="replied">Replied</option>
                      <option value="sent">WhatsApp sent</option>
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
                  {rows.map((g) => (
                    <li key={g.id} className="card overflow-hidden">
                      <Link href={`${root}/${g.id}`} target="_blank" className="block p-4 hover:bg-sand-soft">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="wrap-names font-semibold text-kumkum">{g.nameEn}</p>
                            {g.nameMr && (
                              <p lang={host.event.secondLang ?? "mr"} className="wrap-names text-sm text-ink-soft">
                                {g.nameMr}
                              </p>
                            )}
                            <p className="wrap-names text-sm text-ink-soft">
                              {[g.side, g.mobile ? displayPhone(g.mobile) : "No mobile", g.location].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <span className="flex shrink-0 items-center gap-1">
                            <ReplyBadge replied={g.replied.length} invited={g.functionIds.length} />
                            <ChevronRight className="h-5 w-5 text-ink-soft" aria-hidden="true" />
                          </span>
                        </div>
                        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                          {functions.map((f) => (
                            <div key={f.id} className="flex items-baseline gap-1.5">
                              <dt className="text-ink-soft">{several ? f.name.en : "Coming"}</dt>
                              <dd>{coming(g, f.id)}</dd>
                            </div>
                          ))}
                          {!one && (
                            <div className="flex items-baseline gap-1.5">
                              <dt className="text-ink-soft">Guest count</dt>
                              <dd>{guestCount(g)}</dd>
                            </div>
                          )}
                        </dl>
                        {g.notes && <p className="mt-1 line-clamp-2 text-sm italic text-ink-soft">Note: {g.notes}</p>}
                      </Link>
                      <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-1.5 text-sm">
                        <span className="text-ink-soft">
                          Code <span className="font-mono tracking-[0.12em] text-ink">{g.shortCode}</span>
                        </span>
                        {sent(g)}
                      </div>
                    </li>
                  ))}
                </ul>
                {pager("bottom")}
                <p className="hint mt-3">
                  Showing {n(rows.length)} of {n(guests.length)} · each name opens the {entry}&apos;s page.
                </p>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** A sort link in a column header (a plain link, so it works without JavaScript). */
function SortLink({ label, active, dir, href }: { label: string; active: boolean; dir: SortDir; href: string }) {
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Link href={href} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1 hover:text-kumkum ${active ? "text-kumkum" : ""}`} title={`Sort by ${label.toLowerCase()}`}>
      {label}
      <Icon className={`h-4 w-4 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
    </Link>
  );
}
