import Link from "next/link";
import { CircleCheck, Clock, MessageSquareText, Users } from "lucide-react";
import { hasFriends } from "@/lib/friends";
import { hostGate } from "@/lib/host";
import { formatDay } from "@/lib/i18n";
import { householdMessage } from "@/lib/hostMessages";
import { CARD_PLACEHOLDERS, defaultText, displayPhone, PLACEHOLDERS, whatsappLink, type MessageKind } from "@/lib/outreach";

// The card placeholders are optional (explained separately), so they are not in the "keep these" list.
const KEEP: string[] = PLACEHOLDERS.filter((p) => !Object.values(CARD_PLACEHOLDERS).includes(p as never));
import { publicBaseUrl } from "@/lib/site";
import { listEffort, listHosts, loadNudges } from "@/lib/store/admin";
import { listGuests } from "@/lib/store/supabase";
import { shortStamp } from "@/lib/when";
import { Alert, EmptyState, PageHeader, PageTabs } from "../../../../ui/kit";
import { EventShell, GateMessage } from "../../../HostChrome";
import { cardFont } from "../../../../cardFont";
import DistributionList from "./DistributionList";
import GroupLink from "./GroupLink";
import { groupLinkData } from "./groupData";
import PartyInvites, { type PartyText } from "./PartyInvites";
import { EffortForm, TextEditor } from "./WhatsAppForms";

export const dynamic = "force-dynamic";

type Show = "todo" | "all";
type Tab = "message" | "list" | "time";

export default async function WhatsApp({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ kind?: string; show?: string; tab?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="WhatsApp" />;
  const { host } = gate;
  const kind: MessageKind = sp.kind === "reminder" ? "reminder" : "invite";
  const show: Show = sp.show === "all" ? "all" : "todo";
  const tabNow: Tab = sp.tab === "message" || sp.tab === "time" ? sp.tab : "list";

  // Events other than weddings: one simpler page, by group (stage 2).
  if (host.event.kind !== "wedding") {
    const [families, sentLog, root] = await Promise.all([listGuests(host.client, host.event.id), loadNudges(host.event.id), publicBaseUrl()]);
    const group = host.canManage && hasFriends(host.event.kind) ? await groupLinkData(host, families) : null;
    const groups = host.event.groups.map((g) => ({ id: g.id, name: g.name.en }));
    const byName = [...families].sort((a, b) => a.nameEn.localeCompare(b.nameEn, "en", { sensitivity: "base", numeric: true }));
    const text = (k: MessageKind): PartyText => ({
      text: host.event.messageText[k] ?? defaultText(k, host.event.kind, host.event.secondLang, host.event.inviteFor),
      // In every language the event has, filled in for the first family.
      preview: byName[0]
        ? householdMessage(host, root, { ...byName[0], slipLang: host.event.secondLang ? "both" : "en" }, k)
        : (host.event.messageText[k] ?? defaultText(k, host.event.kind, host.event.secondLang, host.event.inviteFor)),
      isDefault: !host.event.messageText[k],
    });
    return (
      <EventShell host={host} current="whatsapp">
        {group && (
          <>
            <PageHeader title="Invitations" />
            <GroupLink {...group} />
          </>
        )}
        <PartyInvites
          one={host.event.inviteFor === "person"}
          under={!!group}
          slug={slug}
          first={kind}
          groups={groups}
          canEdit={host.canManage}
          texts={{ invite: text("invite"), reminder: text("reminder") }}
          families={byName.map((g) => {
              const n = sentLog.get(g.id);
              const href = (k: MessageKind) => whatsappLink(g.mobile, householdMessage(host, root, g, k));
              return {
                id: g.id,
                name: g.nameEn,
                group: groups.find((x) => x.id === g.groupId)?.name ?? "",
                groupId: g.groupId ?? null,
                place: g.location,
                mobile: g.mobile ? displayPhone(g.mobile) : null,
                replied: g.replied.length > 0,
                waiting: g.replied.length < g.functionIds.length,
                invited: g.invite.waSent || !!n?.invite,
                invitedAt: n?.invite ? shortStamp(n.invite) : null,
                remindedAt: n?.reminder ? shortStamp(n.reminder) : null,
                href: { invite: href("invite"), reminder: href("reminder") },
              };
            })}
        />
      </EventShell>
    );
  }

  const [guests, nudges, base, hosts] = await Promise.all([
    listGuests(host.client, host.event.id),
    loadNudges(host.event.id),
    publicBaseUrl(),
    listHosts(host.event.id),
  ]);
  const effort = await listEffort(host.event.id, hosts);

  const template = host.event.messageText[kind] ?? defaultText(kind, host.event.kind, host.event.secondLang, host.event.inviteFor);
  const message = (g: (typeof guests)[number]) => householdMessage(host, base, g, kind);

  const pending = (g: (typeof guests)[number]) => g.replied.length < g.functionIds.length;
  const sentKey = (id: string) => (kind === "invite" ? nudges.get(id)?.invite : nudges.get(id)?.reminder) ?? null;
  // Reminders go only to households invited on WhatsApp, which have a mobile (owner, 20 Nov); card-only and
  // no-mobile households aren't listed. Invitations list everyone (card-only households with a mobile can be added).
  const pool = kind === "reminder" ? guests.filter((g) => g.invite.wa && !!g.mobile) : guests;
  const notOnWa = guests.length - pool.length;
  // Households that have replied, by any channel (QR on the slip included), are left off both lists (owner, 20 Nov):
  // any reply means they have the invitation; a reminder still goes to one with a function left unanswered.
  const answered = (g: (typeof guests)[number]) => (kind === "invite" ? g.replied.length > 0 : !pending(g));
  const listed = pool.filter((g) => !answered(g));
  const repliedOut = pool.length - listed.length;
  // Invitation: everyone whose WhatsApp invitation hasn't gone. Reminder: no full reply yet.
  const todo = listed.filter((g) => (kind === "invite" ? !g.invite.waSent && !nudges.get(g.id)?.invite : pending(g)));
  const rows = show === "all" ? listed : todo;
  const noMobile = rows.filter((g) => !g.mobile).length;
  const sample = guests[0];

  const totals = effort.reduce((t, e) => ({ minutes: t.minutes + e.minutes, calls: t.calls + e.calls }), { minutes: 0, calls: 0 });
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const sentCount = pool.filter((g) => !!sentKey(g.id)).length;
  const allNoMobile = listed.filter((g) => !g.mobile).length;
  const hours = Math.floor(totals.minutes / 60);
  const mins = totals.minutes % 60;
  const listTitle = show === "all" ? "All households" : kind === "invite" ? "Still to send" : "Still to remind";
  const base_ = `/host/e/${slug}/whatsapp`;
  const pill = (on: boolean) =>
    `flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold ${
      on ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
    }`;
  const switchBox = "grid grid-cols-2 gap-1 rounded-xl border border-line bg-sand-soft p-1";
  const tab = (k: MessageKind, label: string) => (
    <Link href={`${base_}?tab=${tabNow}&kind=${k}`} aria-current={kind === k ? "true" : undefined} className={pill(kind === k)}>
      {label}
    </Link>
  );
  const filterLink = (s: Show, label: string, count: number) => (
    <Link href={`${base_}?tab=list&kind=${kind}&show=${s}`} aria-current={show === s ? "true" : undefined} className={pill(show === s)}>
      {label} ({count.toLocaleString("en-IN")})
    </Link>
  );

  return (
    <EventShell host={host} current="whatsapp">
      <PageHeader title="WhatsApp" subtitle="Each button opens WhatsApp on your phone with the message already written. You press send." />

      <PageTabs
        label="WhatsApp"
        current={tabNow}
        tabs={[
          { key: "list", label: "Distribution list", href: `${base_}?tab=list&kind=${kind}`, icon: Users, count: todo.length },
          { key: "message", label: "Message", href: `${base_}?tab=message&kind=${kind}`, icon: MessageSquareText },
          { key: "time", label: "Time spent chasing", href: `${base_}?tab=time&kind=${kind}`, icon: Clock },
        ]}
      />

      {tabNow !== "time" && (
        <nav aria-label="Message type" className={`${switchBox} mb-4 sm:inline-grid`}>
          {tab("invite", "Invitation")}
          {tab("reminder", "Reminder")}
        </nav>
      )}

      {tabNow === "message" && (
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="card p-[18px] sm:p-[22px]" aria-labelledby="message-title">
          <h2 id="message-title" className="font-display text-[1.25rem] text-ink">
            The message
          </h2>
          <p className="mb-3 text-[0.9375rem] text-ink-soft">
            {host.canManage ? "Only you, as the owner, can edit it." : "Only the event's owner can change it."} Keep{" "}
            {KEEP.map((p, i) => (
              <span key={p}>
                <code className="rounded bg-paper-deep px-1 font-mono text-sm text-ink">{p}</code>
                {i < KEEP.length - 2 ? ", " : i === KEEP.length - 2 ? " and " : ""}
              </span>
            ))}
            : they&apos;re filled in for each family. <span data-mr>The Marathi is a first draft: have a native reader check it.</span>
          </p>
          <p className="mb-3 text-[0.9375rem] text-ink-soft">
            <code className="rounded bg-paper-deep px-1 font-mono text-sm text-ink">{"{card_mr}"}</code> and{" "}
            <code className="rounded bg-paper-deep px-1 font-mono text-sm text-ink">{"{card_en}"}</code> are direct links to the invitation card, if
            you want them. You don&apos;t need them: {"{link}"} opens the reply page, which has the card buttons. A line with one is left out
            when that card isn&apos;t uploaded.
          </p>
          <TextEditor slug={slug} kind={kind} text={template} canEdit={host.canManage} isDefault={!host.event.messageText[kind]} />
        </section>

        <section className="card bg-sand-soft p-[18px] sm:p-[22px]" aria-labelledby="preview-title">
          <h2 id="preview-title" className="mb-3 font-display text-[1.25rem] text-ink">
            {sample ? `Preview · ${sample.nameEn}` : "Preview"}
          </h2>
          {sample ? (
            <div className="wrap-names whitespace-pre-wrap rounded-[14px] bg-card px-4 py-3 text-[0.9375rem] leading-relaxed text-ink shadow-sm">
              {message(sample)}
            </div>
          ) : (
            <p className="hint">Add a household to see a preview.</p>
          )}
          <p className="mt-3 text-sm text-ink-soft">
            When you tap <b>Send</b> on the Distribution list, WhatsApp opens with this message filled in for that household. You still press
            send in WhatsApp.
          </p>
        </section>
      </div>
      )}

      {tabNow === "list" && (
      <section aria-labelledby="send-list">
        <div className="card flex flex-wrap items-center justify-between gap-3 p-[18px] sm:p-[22px]">
          <div className="min-w-0">
            <h2 id="send-list" className="font-display text-[1.375rem] text-ink">
              {listTitle} · {rows.length.toLocaleString("en-IN")}
            </h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              {sentCount.toLocaleString("en-IN")} sent · {repliedOut.toLocaleString("en-IN")} replied
              {kind === "reminder"
                ? ` (reminders go to households waiting) · ${notOnWa.toLocaleString("en-IN")} not on WhatsApp (card only or no mobile), left out`
                : `, left out · ${allNoMobile.toLocaleString("en-IN")} ${allNoMobile === 1 ? "has" : "have"} no mobile`}
            </p>
          </div>
          <nav aria-label="Which households" className={switchBox}>
            {filterLink("todo", "To do", todo.length)}
            {filterLink("all", "All", listed.length)}
          </nav>
        </div>
        {noMobile > 0 && (
          <div className="mt-3">
            <Alert tone="warn">
              {noMobile} of these {noMobile === 1 ? "has" : "have"} no mobile number. Add one on their household page, or reach them another
              way.
            </Alert>
          </div>
        )}

        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={CircleCheck} title={guests.length === 0 ? "No households yet" : kind === "invite" ? "All invitations sent" : pool.length === 0 ? "Nobody on WhatsApp yet" : "Everyone has replied"}>
              {guests.length === 0
                ? "Add households on the Guest list first."
                : kind === "invite"
                  ? "Every household has been sent the invitation from here."
                  : pool.length === 0
                    ? "No household is invited on WhatsApp yet. Reminders go only to those."
                    : "There is nobody left to remind."}
            </EmptyState>
          </div>
        ) : (
          <DistributionList
            slug={slug}
            kind={kind}
            showSide={!host.side}
            cardFont={{ family: `${cardFont.style.fontFamily}, serif`, className: cardFont.className }}
            rows={rows.map((g) => {
              const n = nudges.get(g.id);
              return {
                id: g.id,
                nameEn: g.nameEn,
                nameMr: g.nameMr,
                location: g.location,
                shortCode: g.shortCode,
                side: g.side,
                mobile: g.mobile ? displayPhone(g.mobile) : null,
                replied: g.replied.length,
                invited: g.functionIds.length,
                invitationSent: n?.invite ? shortStamp(n.invite) : null,
                invitationSentAt: n?.invite ?? null,
                reminders: n?.reminders ? `${n.reminders}, last ${shortStamp(n.reminder!)}` : "0",
                reminderCount: n?.reminders ?? 0,
                href: whatsappLink(g.mobile, message(g)),
                sentBefore: !!sentKey(g.id) || (kind === "invite" && g.invite.waSent),
                invite: g.invite,
              };
            })}
          />
        )}
        <p className="hint mt-3">
          &quot;Invitation sent&quot; and &quot;Reminders&quot; record when the message was opened in WhatsApp from here; Pangat can&apos;t see
          whether it was actually sent.
        </p>
        {kind === "invite" && (
          <p className="hint mt-2 lg:hidden">
            <b>Share card with their name</b> makes that household&apos;s invitation card with their name on it and attaches it, with the
            message, in WhatsApp. WhatsApp then asks you to pick the contact.
          </p>
        )}
      </section>
      )}

      {tabNow === "time" && (
      <section className="card p-[18px] sm:p-7" aria-labelledby="effort-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-60">
            <h2 id="effort-title" className="font-display text-[1.25rem] text-ink">
              Time spent chasing replies
            </h2>
            <p className="text-[0.9375rem] text-ink-soft">
              Log the time and calls the family spends chasing replies, outside Pangat too. The review uses this to judge whether Pangat saves
              effort.
            </p>
          </div>
          <dl className="flex gap-8">
            <div>
              <dd className="font-display text-[1.5rem] leading-none">
                {hours} h {mins} m
              </dd>
              <dt className="mt-1 text-sm text-ink-soft">total time</dt>
            </div>
            <div>
              <dd className="font-display text-[1.5rem] leading-none">{totals.calls.toLocaleString("en-IN")}</dd>
              <dt className="mt-1 text-sm text-ink-soft">phone calls</dt>
            </div>
          </dl>
        </div>
        <div className="mt-5">
          <EffortForm slug={slug} today={today} />
        </div>
        {effort.length > 0 && (
          <>
            <div className="mt-5 hidden overflow-x-auto rounded-[14px] border border-line lg:block">
              <table className="table-p">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Who</th>
                    <th>Minutes</th>
                    <th>Calls</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {effort.slice(0, 50).map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{formatDay(`${e.loggedOn}T12:00:00+05:30`, "en")}</td>
                      <td className="[overflow-wrap:anywhere]">{e.who ?? "—"}</td>
                      <td>{e.minutes}</td>
                      <td>{e.calls}</td>
                      <td>{e.note ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-5 space-y-2 lg:hidden">
              {effort.slice(0, 50).map((e) => (
                <li key={e.id} className="rounded-xl border border-line p-3 text-sm">
                  <p className="font-semibold">
                    {formatDay(`${e.loggedOn}T12:00:00+05:30`, "en")} · {e.minutes} min · {e.calls} calls
                  </p>
                  {e.note && <p>{e.note}</p>}
                  {e.who && <p className="text-xs text-ink-soft [overflow-wrap:anywhere]">{e.who}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      )}
    </EventShell>
  );
}
