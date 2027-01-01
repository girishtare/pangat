import { isoToIstInput } from "@/lib/events";
import { hostGate, type HostContext } from "@/lib/host";
import { displayPhone } from "@/lib/outreach";
import { dashboardViewStats, functionUsage, listHosts, MAX_CO_OWNERS_PER_SIDE } from "@/lib/store/admin";
import { loadHouseholdKeys } from "@/lib/store/supabase";
import { longStamp, shortWhen } from "@/lib/when";
import { Alert, PageHeader, PageTabs, Section } from "../../../../ui/kit";
import { EventShell, GateMessage } from "../../../HostChrome";
import { AddFunctionButton, EditHostForm, EventForm, FunctionEditor, InviteCoOwner, NewFunctionForm, RemoveHostButton, ResendInviteButton } from "./SettingsForms";
import PopupButton from "../../../../ui/PopupButton";
import TripSection, { type TripFamilyReply } from "./TripSection";
import { dateOf, tripRange } from "@/lib/trip";
import DeleteEvent from "./DeleteEvent";
import CardUpload from "./CardUpload";
import CardNamePlacer from "./CardNamePlacer";
import PlacesMarathi from "./PlacesMarathi";
import NamedCards from "./NamedCards";
import { cardTypeOf } from "@/lib/cardName";
import { cardFont } from "../../../../cardFont";
import { CalendarDays, Pencil, SlidersHorizontal, Users } from "lucide-react";
import { SIDE_NAME, sideBadge } from "@/lib/sides";
import { ClearReplies } from "../admin/ClearReplies";
import { replyRows } from "../admin/replyRows";
import { hasFriends } from "@/lib/friends";
import { asksFor } from "@/lib/inviteFor";
import { peopleToTell } from "@/lib/eventChanges";
import InviteForSection from "./InviteForSection";
import FriendSettings from "./FriendSettings";
import { friendRows } from "./friendRows";
import { KIND_NAME } from "@/lib/newEvent";


export const dynamic = "force-dynamic";

const dateOnly = (iso: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(iso));

type Tab = "details" | "functions" | "people";

/** Who said yes to which dates, so Change the dates can say what would happen. */
async function tripFamilies(host: HostContext): Promise<TripFamilyReply[]> {
  const { data, error } = await host.client.from("households").select("name_en, responses(function_id, status)").eq("event_id", host.event.id).order("name_en").range(0, 4999);
  if (error) throw new Error(`replies lookup failed: ${error.message}`);
  const date = new Map(host.functions.map((f) => [f.id, dateOf(f.startsAt)]));
  return (data ?? []).map((h) => ({
    name: h.name_en as string,
    yes: h.responses.filter((r) => r.status === "yes").map((r) => date.get(r.function_id as string)!),
    replied: h.responses.length > 0,
  }));
}

export default async function EventSettings({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const { tab: tabParam } = await searchParams;
  const tab: Tab = tabParam === "functions" || tabParam === "people" ? tabParam : "details";
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="Event settings" />;
  const { host } = gate;

  if (!host.canManage) {
    return (
      <EventShell host={host} current="settings">
        <PageHeader title="Event settings" subtitle="Only the event's owner can change these." />
        <Alert tone="info">Only the event&apos;s owner can change the event. Ask them if something needs changing.</Alert>
      </EventShell>
    );
  }

  // Events other than weddings have everything on one page (additional-features 2.11).
  const party = host.event.kind !== "wedding";
  const trip = host.event.kind === "trip";
  const show = (t: Tab) => party || tab === t;

  // A real household per side for the "Name on the envelope" preview (one with a place, by name).
  const sampleFor = async (side: "bride" | "groom") => {
    if (party || tab !== "details" || (!host.event.cards[side].en && !host.event.cards[side].mr)) return null;
    const { data } = await host.client
      .from("households")
      .select("name_en, name_mr, location")
      .eq("event_id", host.event.id)
      .eq("side", side)
      .not("location", "is", null)
      .order("name_en")
      .limit(1);
    const h = data?.[0];
    return h ? { nameEn: h.name_en as string, nameMr: (h.name_mr as string | null) ?? null, location: (h.location as string | null) ?? null } : null;
  };
  const [usage, hosts, households, views, sampleBride, sampleGroom, replies, tripReplies, friends, tell] = await Promise.all([
    Promise.all((trip ? [] : host.functions).map((f) => functionUsage(host.event.id, f.id))),
    listHosts(host.event.id),
    loadHouseholdKeys(host.event.id),
    dashboardViewStats(host.event.id),
    sampleFor("bride"),
    sampleFor("groom"),
    party ? replyRows(host) : null,
    trip ? tripFamilies(host) : null,
    hasFriends(host.event.kind) ? friendRows(host) : null,
    asksFor(host.event.kind) ? peopleToTell(host) : null,
  ]);
  // Every place the households stay at, with how many households, for "Places in Marathi".
  const anyMarathiCard = !!(host.event.cards.bride.mr || host.event.cards.groom.mr);
  const places =
    !party && tab === "details" && anyMarathiCard
      ? await (async () => {
          const { data } = await host.client.from("households").select("location").eq("event_id", host.event.id).not("location", "is", null).range(0, 4999);
          const count = new Map<string, number>();
          for (const r of data ?? []) {
            const loc = String(r.location ?? "").trim();
            if (loc) count.set(loc, (count.get(loc) ?? 0) + 1);
          }
          return [...count].map(([en, n]) => ({ en, count: n })).sort((a, b) => b.count - a.count || a.en.localeCompare(b.en));
        })()
      : [];
  const fallbackSample = { nameEn: "Shri A. Joshi and family", nameMr: "श्री. अ. जोशी सहपरिवार", location: "Borivali, Mumbai" };
  const samples = { bride: sampleBride ?? fallbackSample, groom: sampleGroom ?? fallbackSample };
  // A co-owner of both sides counts on each side's limit.
  const coOwners = {
    bride: hosts.filter((h) => h.role === "co_owner" && h.side !== "groom").length,
    groom: hosts.filter((h) => h.role === "co_owner" && h.side !== "bride").length,
  };
  const full = { bride: coOwners.bride >= MAX_CO_OWNERS_PER_SIDE, groom: coOwners.groom >= MAX_CO_OWNERS_PER_SIDE };
  const role = (h: (typeof hosts)[number]) =>
    h.role === "owner" ? (
      <span className="font-bold">Owner</span>
    ) : (
      <span className={`badge ${sideBadge(h.side)}`}>
        Co-owner{party ? "" : ` · ${h.side === "groom" ? "Groom" : h.side === "bride" ? "Bride" : "Both"}`}
      </span>
    );
  const editButton = (h: (typeof hosts)[number]) => (
    <PopupButton
      label={<Pencil className="h-4 w-4" aria-label={`Edit ${h.displayName}`} />}
      title={h.role === "owner" ? "Edit owner" : "Edit co-owner"}
      className="btn btn-quiet btn-sm"
    >
      <EditHostForm
        party={party}
        slug={slug}
        full={full}
        host={{
          userId: h.userId,
          fullName: h.fullName ?? (h.displayName !== h.email ? h.displayName : null),
          email: h.email,
          phone: h.phone ?? null,
          side: h.side,
          role: h.role,
        }}
      />
    </PopupButton>
  );
  const name = (h: (typeof hosts)[number]) => (
    <>
      <span className={h.displayName !== h.email ? "font-semibold" : "text-ink-soft"}>{h.displayName !== h.email ? h.displayName : "No name yet"}</span>
      {h.userId === host.userId && <span className="font-normal text-ink-soft"> (you)</span>}
    </>
  );
  const signedIn = (h: (typeof hosts)[number]) =>
    !h.confirmed ? (
      <span className="inline-flex flex-wrap items-center justify-center gap-x-1">
        Invited, not signed in yet
        {h.role !== "owner" && <ResendInviteButton slug={slug} userId={h.userId} />}
      </span>
    ) : h.lastSignInAt ? (
      longStamp(h.lastSignInAt)
    ) : (
      "Never"
    );
  const viewText = (userId: string) => {
    const v = views.get(userId);
    return v ? `${v.count}, last ${dateOnly(v.last)}` : "0";
  };

  const deleteBox = (
        <section className="card mt-5 border-danger/40 p-[18px] sm:p-[22px]" aria-labelledby="danger-title">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="danger-title" className="font-display text-[1.25rem] text-danger-ink">
                Delete this event
              </h2>
              <p className="text-[0.9375rem] text-ink-soft">
                For an event created by mistake. Everything in it is deleted for everyone and can&apos;t be recovered.
              </p>
            </div>
            <DeleteEvent slug={slug} eventName={host.event.name.en} households={households.length} party={party} />
          </div>
        </section>
  );

  return (
    <EventShell host={host} current="settings">
      <PageHeader title="Event settings" subtitle="Only you, as the owner, can change these." />

      {!party && (
      <PageTabs
        label="Event settings"
        current={tab}
        tabs={[
          { key: "details", label: "Event details", href: `/host/e/${slug}/settings`, icon: SlidersHorizontal },
          { key: "functions", label: "Functions", href: `/host/e/${slug}/settings?tab=functions`, icon: CalendarDays, count: host.functions.length },
          { key: "people", label: "Owner and co-owners", href: `/host/e/${slug}/settings?tab=people`, icon: Users, count: hosts.length },
        ]}
      />
      )}

      {show("details") && (
        <Section id="details" title={party ? "Event" : "Event details"}>
          <EventForm
            slug={slug}
            nameEn={host.event.name.en}
            nameMr={host.event.name.mr}
            cutoff={isoToIstInput(host.event.cutoffAt)}
            yesShowRate={host.event.yesShowRate}
            pendingShowRate={host.event.pendingShowRate}
            contactBride={host.event.contactPhone.bride}
            contactGroom={host.event.contactPhone.groom}
            catererDueOn={host.event.catererDueOn}
            catererFinalOn={host.event.catererFinalOn}
            party={party ? { kindName: KIND_NAME[host.event.kind] ?? "Other", askArrival: host.event.askArrival, trip } : undefined}
          />
        </Section>
      )}

      {tell && (
        <InviteForSection
          key={host.event.inviteFor ?? "none"}
          slug={slug}
          saved={host.event.inviteFor}
          tell={tell}
          ownText={!!(host.event.messageText.invite || host.event.messageText.reminder)}
        />
      )}

      {!party && tab === "details" && (
        <Section
          className="mt-5"
          title="Invitation card"
          subtitle={`Each side's own wedding card, as a PDF or an image (JPG, PNG), ${host.event.secondLang ? "in English and in Marathi" : "in English"}. A guest gets their side's card as a button on their reply page (the one link in the WhatsApp message opens it)${host.event.secondLang ? ", in their household's language (Slips → Language of each slip)" : ""}. Only you can upload them.`}
        >
          <div className="space-y-5">
            {(["bride", "groom"] as const).map((sd) => (
              <div key={sd}>
                <h3 className="mb-2 font-bold">{SIDE_NAME[sd]}</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {host.event.secondLang && <CardUpload slug={slug} side={sd} lang="mr" has={!!host.event.cards[sd].mr} />}
                  <CardUpload slug={slug} side={sd} lang="en" has={!!host.event.cards[sd].en} />
                </div>
                {/* The guest's name and place on the envelope page (owner, 19 Nov). */}
                <div className="mt-3 space-y-3">
                  {(["mr", "en"] as const).map((l) => {
                    const path = host.event.cards[sd][l];
                    return path ? (
                      <CardNamePlacer
                        key={l}
                        slug={slug}
                        side={sd}
                        lang={l}
                        type={cardTypeOf(path)}
                        sample={samples[sd]}
                        saved={host.event.cardNameLayout[`${sd}-${l}`] ?? null}
                        family={cardFont.style.fontFamily}
                        fontClass={cardFont.className}
                        placesMr={host.event.placeNamesMr}
                      />
                    ) : null;
                  })}
                </div>
              </div>
            ))}
            {places.length > 0 && <PlacesMarathi slug={slug} places={places} saved={host.event.placeNamesMr} />}
            {host.canManage && Object.keys(host.event.cardNameLayout).length > 0 && (
              <NamedCards slug={slug} family={`${cardFont.style.fontFamily}, serif`} fontClass={cardFont.className} />
            )}
          </div>
        </Section>
      )}

      {!party && tab === "details" && deleteBox}

      {trip && host.functions.length > 0 && (
        <TripSection
          slug={slug}
          range={tripRange(host.functions.map((f) => f.startsAt))!}
          days={host.functions.map((f) => ({ id: f.id, date: dateOf(f.startsAt), name: f.name.en, plan: f.plan }))}
          venue={host.functions[0].venue}
          mapUrl={host.functions[0].mapUrl}
          food={!host.functions[0].catered ? "none" : host.functions[0].vegOnly ? "veg" : "both"}
          families={tripReplies ?? []}
        />
      )}

      {show("functions") && !trip && (
        <Section
          className={party ? "mt-5" : undefined}
          id="functions"
          title="Functions"
          subtitle="Each function gets its own headcount. Guests see them in date order. Times are Indian Standard Time."
          actions={<AddFunctionButton />}
        >
          <div className="space-y-3">
            {host.functions.map((f, i) => (
              <FunctionEditor
                key={f.id}
                slug={slug}
                id={f.id}
                icon={f.icon}
                usedIcons={host.functions.filter((o) => o.id !== f.id && o.icon).map((o) => ({ icon: o.icon!, by: o.name.en }))}
                nameEn={f.name.en}
                nameMr={f.name.mr}
                startsAt={isoToIstInput(f.startsAt)}
                when={shortWhen(f.startsAt)}
                venue={f.venue}
                mapUrl={f.mapUrl}
                catered={f.catered}
                vegOnly={f.vegOnly}
                invites={usage[i].invites}
                replies={usage[i].replies}
                party={party}
              />
            ))}
            <NewFunctionForm
              slug={slug}
              party={party}
              households={households.length}
              usedIcons={host.functions.filter((o) => o.icon).map((o) => ({ icon: o.icon!, by: o.name.en }))}
            />
          </div>
        </Section>
      )}

      {friends && <FriendSettings slug={slug} access={friends.access} families={friends.families} />}

      {show("people") && (
        <Section
          className={party ? "mt-5" : undefined}
          id="people"
          title="Owner and co-owners"
          subtitle={party ? `${coOwners.bride} of ${MAX_CO_OWNERS_PER_SIDE} co-owners. They see and change the whole guest list, and send invitations.` : `Up to ${MAX_CO_OWNERS_PER_SIDE} co-owners on each side (bride's side ${coOwners.bride} of ${MAX_CO_OWNERS_PER_SIDE}, groom's side ${coOwners.groom} of ${MAX_CO_OWNERS_PER_SIDE}; a co-owner of both sides counts on each). A co-owner works on their side, or both; only you change these settings and the caterer numbers.`}
          actions={<InviteCoOwner slug={slug} full={full} party={party} />}
        >
          <div className="relative hidden overflow-x-auto rounded-[14px] border border-line lg:block">
            <table className="table-p min-w-[900px]">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email and mobile</th>
                  <th>Role</th>
                  <th>Last signed in</th>
                  <th>Dashboard visits</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {hosts.map((h) => (
                  <tr key={h.userId}>
                    <td className="whitespace-nowrap">{name(h)}</td>
                    <td className="whitespace-nowrap">
                      {h.email}
                      <div className="text-sm text-ink-soft">{h.phone ? displayPhone(h.phone) : "No mobile yet"}</div>
                    </td>
                    <td>{role(h)}</td>
                    <td className="whitespace-nowrap">{signedIn(h)}</td>
                    <td className="whitespace-nowrap">{viewText(h.userId)}</td>
                    <td className="whitespace-nowrap">
                      {/* Pencil first, then Remove (co-owners only); the owner's pencil sits in the same column. */}
                      <span className="inline-flex items-center gap-1">
                        {editButton(h)}
                        {h.role !== "owner" ? (
                          <RemoveHostButton slug={slug} userId={h.userId} email={h.email} />
                        ) : (
                          <span className="inline-block w-[4.75rem]" aria-hidden="true" />
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 lg:hidden">
            {hosts.map((h) => (
              <li key={h.userId} className="rounded-[14px] border border-line p-3.5">
                <p>{name(h)}</p>
                <p className="text-sm [overflow-wrap:anywhere]">{h.email}</p>
                <p className="text-sm text-ink-soft">{h.phone ? displayPhone(h.phone) : "No mobile yet"}</p>
                <div className="mt-1">{role(h)}</div>
                {/* A div, not a p: the Send again button is a form. */}
                <div className="mt-1 text-sm text-ink-soft">
                  Last signed in: {signedIn(h)} · Dashboard visits: {viewText(h.userId)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {editButton(h)}
                  {h.role !== "owner" && <RemoveHostButton slug={slug} userId={h.userId} email={h.email} />}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {party && (
        <>
          <Section className="mt-5" title="Put something right" subtitle={`Clear a ${host.event.inviteFor === "person" ? "guest" : "family"}'s reply for test replies and mistakes. Their link keeps working, and they count as waiting again.`}>
            <ClearReplies slug={slug} rows={replies ?? []} party />
          </Section>
          {deleteBox}
        </>
      )}
    </EventShell>
  );
}
