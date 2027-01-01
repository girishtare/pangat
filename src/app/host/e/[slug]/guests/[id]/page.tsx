import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, TriangleAlert } from "lucide-react";
import { hasFriends } from "@/lib/friends";
import { hostGate } from "@/lib/host";
import { formatDay } from "@/lib/i18n";
import { displayPhone } from "@/lib/outreach";
import { loadHousehold } from "@/lib/store/admin";
import { shortDay, shortStamp } from "@/lib/when";
import { Alert, Section } from "../../../../../ui/kit";
import { EventShell, GateMessage } from "../../../../HostChrome";
import { CopyLink, DeleteHousehold, DetailsForm, ReplyForm, SaveAndBack } from "./HouseholdForms";
import TripReplyForm from "./TripReplyForm";
import CardDownload from "../CardDownload";
import { SIDE_NAME, sideBadge } from "@/lib/sides";

export const dynamic = "force-dynamic";

const SOURCE: Record<string, string> = {
  qr: "by the guest, from the QR code",
  link: "by the guest, from their link",
  code: "by the guest, with their short code",
  on_behalf: "by a host, on their behalf",
};

export default async function Household({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="Household" />;
  const { host } = gate;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [hh, placeRows] = await Promise.all([
    loadHousehold(host.event.id, id),
    host.client.from("households").select("location").eq("event_id", host.event.id).not("location", "is", null).range(0, 4999),
  ]);
  if (!hh || (host.side && host.side !== hh.side)) notFound();
  const party = host.event.kind !== "wedding";
  const one = host.event.inviteFor === "person";
  const trip = host.event.kind === "trip";
  const groupName = party ? host.event.groups.find((g) => g.id === hh.groupId)?.name.en : null;
  const places = [...new Set((placeRows.data ?? []).map((r) => String(r.location ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const locationMr = hh.location ? (host.event.placeNamesMr[hh.location] ?? null) : null;

  const invited = host.functions.filter((f) => hh.functionIds.includes(f.id));
  const latest = hh.responses.map((r) => r.updatedAt).sort().at(-1);
  const latestSource = hh.responses.find((r) => r.updatedAt === latest)?.source;
  const closed = Date.now() > new Date(host.event.cutoffAt).getTime();
  // More people than the card's guest count (a guide only: guests aren't stopped).
  const coming = Math.max(0, ...hh.responses.map((r) => (r.status === "yes" ? r.heads : 0)));
  const over = !one && hh.softCap !== null && coming > hh.softCap;

  return (
    <EventShell host={host} current="guests">
      {/* Saves the details first, then back to the list (owner, 19 Nov). */}
      <nav aria-label="Breadcrumb" className="mb-3">
        <SaveAndBack />
      </nav>

      <header className="card mb-4 flex flex-wrap items-center justify-between gap-4 p-[18px] sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {party ? groupName && <span className="badge badge-no">{groupName}</span> : <span className={`badge ${sideBadge(hh.side)}`}>{SIDE_NAME[hh.side]}</span>}
            <span className="text-sm text-ink-soft">
              Code <span className="font-mono tracking-[0.12em] text-ink">{hh.shortCode}</span>
            </span>
          </div>
          <h1 className="wrap-names mt-2 font-display text-[1.75rem] leading-[1.2] text-ink lg:text-[2.125rem]">{hh.nameEn}</h1>
          <p className="wrap-names mt-1 text-ink-soft">
            {hh.nameMr && (
              <>
                <span lang={host.event.secondLang ?? "mr"}>{hh.nameMr}</span>
                {" · "}
              </>
            )}
            {hh.location && (
              <>
                {hh.location}
                {locationMr && <span lang={host.event.secondLang ?? "mr"}> ({locationMr})</span>}
                {" · "}
              </>
            )}
            {hh.mobile ? <span className="whitespace-nowrap">{displayPhone(hh.mobile)}</span> : <span className="font-semibold text-haldi-deep">No mobile</span>}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <CopyLink path={hh.linkCode ? `/i/${hh.linkCode}` : `/r/${hh.token}`} />
          {Object.keys(host.event.cardNameLayout).length > 0 && <CardDownload slug={slug} id={hh.id} name={hh.nameEn} />}
          {!party && (
            <Link href={`/host/e/${slug}/slips?tab=print&ids=${hh.id}`} className="btn btn-secondary">
              <Printer className="h-5 w-5" aria-hidden="true" />
              Print this slip
            </Link>
          )}
        </div>
      </header>

      {over && (
        <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-haldi bg-haldi/25 px-4 py-3 text-ink">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-haldi-deep" aria-hidden="true" />
          <span>
            <strong>{coming} are coming</strong>, but you invited <strong>{hh.softCap}</strong>. Call them, or change the guest count below.
          </span>
        </p>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section
          title="Reply on their behalf"
          subtitle={
            <>
              {latest ? (
                <>
                  Last reply: <b className="text-ink">{SOURCE[latestSource ?? ""] ?? ""}</b> · {shortStamp(latest)}.
                </>
              ) : (
                "No reply yet."
              )}{" "}
              Use this when they tell you by phone or in person. They can still change it from their link.
            </>
          }
        >
          {closed && (
            <div className="mb-4">
              <Alert tone="info">
                Guests could reply until {formatDay(host.event.cutoffAt, "en")}. You can still record or change their reply here.
              </Alert>
            </div>
          )}
          {invited.length === 0 ? (
            <Alert tone="warn">They are not invited to any function. Tick one under {party ? "Details" : "Details and invitations"}.</Alert>
          ) : trip ? (
            <TripReplyForm
              slug={slug}
              id={hh.id}
              one={one}
              usual={one ? 1 : (hh.softCap ?? 2)}
              days={invited.map((f) => ({ id: f.id, name: f.name.en, plan: f.plan }))}
              asksVeg={invited[0].catered && !invited[0].vegOnly}
              replies={hh.responses}
            />
          ) : (
            <ReplyForm
              one={one}
              slug={slug}
              id={hh.id}
              functions={invited.map((f) => {
                const r = hh.responses.find((x) => x.functionId === f.id);
                return {
                  id: f.id,
                  name: f.name.en,
                  when: shortDay(f.startsAt),
                  catered: f.catered,
                  vegOnly: f.vegOnly,
                  current: r ? { status: r.status, heads: r.heads, veg: r.veg, arrivalSlot: r.arrivalSlot } : null,
                };
              })}
            />
          )}
        </Section>

        <div className="grid gap-5">
          <Section title={party ? "Details" : "Details and invitations"}>
            <DetailsForm
              slug={slug}
              id={hh.id}
              hostSide={host.side}
              side={hh.side}
              nameEn={hh.nameEn}
              nameMr={hh.nameMr}
              mobile={hh.mobile}
              emails={hasFriends(host.event.kind) ? hh.emails : undefined}
              softCap={hh.softCap}
              location={hh.location}
              notes={hh.notes}
              lang={hh.slipLang}
              inviteBy={hh.inviteBy}
              functions={(trip ? host.functions.slice(0, 1) : host.functions).map((f) => ({
                id: f.id,
                name: f.name.en,
                invited: hh.functionIds.includes(f.id),
                replied: hh.responses.some((r) => r.functionId === f.id),
              }))}
              places={places}
              placesMr={host.event.placeNamesMr}
              isOwner={host.canManage}
              party={party ? { groups: host.event.groups.map((g) => ({ id: g.id, name: g.name.en })), selected: hh.groupId ?? null, person: host.event.kind === "get_together" || trip, one } : undefined}
            />
          </Section>
          <DeleteHousehold slug={slug} id={hh.id} name={hh.nameEn} replied={hh.responses.length > 0} party={party} />
        </div>
      </div>
    </EventShell>
  );
}
