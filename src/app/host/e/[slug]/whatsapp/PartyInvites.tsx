"use client";

import { useSecondLang } from "../../../../ui/SecondLang";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { CircleCheck, Pencil, Plus, SkipForward, X } from "lucide-react";
import type { MessageKind } from "@/lib/outreach";
import { entries, entryWords } from "@/lib/inviteFor";
import { EmptyState, PageHeader, WhatsAppIcon } from "../../../../ui/kit";
import PopupButton from "../../../../ui/PopupButton";
import { recordSend } from "./actions";
import { TextEditor } from "./WhatsAppForms";

export interface PartyFamily {
  id: string;
  name: string;
  group: string;
  groupId: string | null;
  place: string | null;
  mobile: string | null; // shown as written
  replied: boolean;
  /** Still to answer at least one function. */
  waiting: boolean;
  invitedAt: string | null; // formatted
  invited: boolean;
  remindedAt: string | null; // formatted
  /** wa.me links with each message, or null without a mobile. */
  href: Record<MessageKind, string | null>;
}

export interface PartyText {
  text: string;
  preview: string;
  isDefault: boolean;
}

/** Invitations for an event that isn't a wedding: WhatsApp only, by group. */
export default function PartyInvites({
  slug,
  first,
  families,
  one = false,
  groups,
  texts,
  canEdit,
  under = false,
}: {
  slug: string;
  first: MessageKind;
  families: PartyFamily[];
  /** Each invitation is for one person. */
  one?: boolean;
  groups: { id: string; name: string }[];
  texts: Record<MessageKind, PartyText>;
  canEdit: boolean;
  /** Below the group link, with a smaller heading. */
  under?: boolean;
}) {
  const { name: secondName } = useSecondLang();
  const [kind, setKind] = useState<MessageKind>(first);
  const [group, setGroup] = useState("");
  // Opened from here since the page was loaded: they stay on screen, marked, until then.
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<{ ids: string[]; at: number; sent: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = (id: string, k: MessageKind = kind) => `${k} ${id}`;

  const due = (f: PartyFamily, k: MessageKind) => (k === "invite" ? !f.invited && !f.replied : f.invited && f.waiting && !!f.mobile);
  const inGroup = (f: PartyFamily) => !group || f.groupId === group;
  const count = (k: MessageKind) => families.filter((f) => inGroup(f) && due(f, k)).length;
  const shown = families.filter((f) => inGroup(f) && (due(f, kind) || opened.has(key(f.id))));
  const sendable = shown.filter((f) => f.href[kind] && !opened.has(key(f.id)));
  const toSend = count(kind);
  const [entry, plural] = entryWords(one);
  const families_ = (v: number) => entries(v, one);

  const send = (f: PartyFamily) => {
    setOpened((s) => new Set(s).add(key(f.id)));
    void recordSend(slug, f.id, kind);
  };
  const start = () => {
    setQueue({ ids: sendable.map((f) => f.id), at: 0, sent: 0 });
    dialog.current?.showModal();
  };
  const stop = () => dialog.current?.close();
  const current = queue ? families.find((f) => f.id === queue.ids[queue.at]) : undefined;
  const step = (sent: number) => setQueue((q) => (q ? { ...q, at: q.at + 1, sent: q.sent + sent } : q));

  const pill = (on: boolean) =>
    `flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold sm:flex-none ${
      on ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
    }`;
  const switchBox = "flex flex-wrap gap-1 rounded-xl border border-line bg-sand-soft p-1";
  const tab = (k: MessageKind, label: string) => (
    <button type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={pill(kind === k)}>
      {label} {count(k)}
    </button>
  );
  const button = (f: PartyFamily): ReactNode => {
    const href = f.href[kind];
    if (!href) {
      return (
        <Link href={`/host/e/${slug}/guests/${f.id}`} className="btn btn-secondary btn-sm whitespace-nowrap">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add a mobile
        </Link>
      );
    }
    const again = opened.has(key(f.id));
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => send(f)} className={`btn btn-sm whitespace-nowrap ${again ? "btn-secondary" : "btn-whatsapp"}`}>
        <WhatsAppIcon className="h-5 w-5" />
        {again ? "Send again" : kind === "invite" ? "Send" : "Remind"}
      </a>
    );
  };

  const title = toSend
    ? `${families_(toSend)} to ${kind === "invite" ? "invite" : "remind"}`
    : kind === "invite"
      ? "Nobody left to invite"
      : "Nobody left to remind";
  const subtitle = "Each button opens WhatsApp with the message written. You press send.";

  return (
    <div className="max-w-3xl">
      {under ? (
        <>
          <h2 className="font-display text-[1.375rem] text-ink">Or send each {entry} their own link</h2>
          <p className="mb-4 mt-0.5 text-ink-soft">
            {title}. {subtitle}
          </p>
        </>
      ) : (
        <PageHeader title={title} subtitle={subtitle} />
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div role="group" aria-label="Message" className={switchBox}>
          {tab("invite", "First invitation")}
          {tab("reminder", "Reminder")}
        </div>
        {groups.length > 0 && (
          <div role="group" aria-label="Group" className={switchBox}>
            {[{ id: "", name: "All" }, ...groups].map((g) => (
              <button key={g.id || "all"} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} className={pill(group === g.id)}>
                {g.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {sendable.length > 1 && (
        <button type="button" onClick={start} className="btn btn-whatsapp mt-4 w-full sm:w-auto">
          <WhatsAppIcon className="h-5 w-5" />
          Send one after another
        </button>
      )}

      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyState icon={CircleCheck} title={families.length === 0 ? `No ${plural} yet` : group ? "Nobody in this group is waiting." : "Nobody is waiting."}>
            {families.length === 0 ? (
              <Link href={`/host/e/${slug}/guests`} className="font-semibold text-kumkum underline">
                Add {plural} on the Guest list
              </Link>
            ) : null}
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((f) => (
            <li key={f.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <Link href={`/host/e/${slug}/guests/${f.id}`} className="wrap-names font-semibold text-kumkum underline-offset-2 hover:underline">
                  {f.name}
                </Link>
                <p className="wrap-names text-sm text-ink-soft">{[f.group, f.place, f.mobile ?? "No mobile"].filter(Boolean).join(" · ")}</p>
                {opened.has(key(f.id)) ? (
                  <p role="status" className="mt-0.5 text-sm font-semibold text-leaf">
                    Opened in WhatsApp just now
                  </p>
                ) : kind === "reminder" ? (
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {f.remindedAt ? `Reminded ${f.remindedAt}` : f.invitedAt ? `Invited ${f.invitedAt}` : "Invited"}
                  </p>
                ) : null}
              </div>
              {button(f)}
            </li>
          ))}
        </ul>
      )}

      <section className="card mt-6 bg-sand-soft p-[18px] sm:p-[22px]" aria-labelledby="says-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="says-title" className="font-display text-[1.25rem] text-ink">
            What the {kind === "invite" ? "invitation" : "reminder"} says
          </h2>
          {canEdit && (
            <PopupButton
              key={kind}
              label={
                <>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit the message
                </>
              }
              title={kind === "invite" ? "Edit the invitation" : "Edit the reminder"}
              className="btn btn-secondary btn-sm"
            >
              <p className="my-3 text-sm text-ink-soft">
                Keep {"{link}"}: it becomes each {entry}&apos;s own reply link. {"{name_en}"}, <span data-mr>{"{name_mr}"}, </span>{"{event_en}"}, <span data-mr>{"{event_mr}"}, </span>
                {"{date_en}"}<span data-mr>, {"{date_mr}"}</span> and {"{phone}"} are filled in too. <span data-mr>The {secondName} is a first draft: have a native reader check it.</span>
              </p>
              <TextEditor slug={slug} kind={kind} text={texts[kind].text} canEdit isDefault={texts[kind].isDefault} />
            </PopupButton>
          )}
        </div>
        <div className="wrap-names mt-3 whitespace-pre-wrap rounded-[14px] bg-card px-4 py-3 text-[0.9375rem] leading-relaxed text-ink shadow-sm">
          {texts[kind].preview}
        </div>
      </section>

      {/* One family at a time, filling the screen. */}
      <dialog
        ref={dialog}
        onClose={() => setQueue(null)}
        aria-label="Send one after another"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-paper p-0 text-ink"
      >
        {queue && (
          <div className="mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-4 px-6 py-10 text-center">
            {current ? (
              <>
                <p className="text-sm font-semibold text-ink-soft">
                  {one ? "Guest" : "Family"} {queue.at + 1} of {queue.ids.length}
                </p>
                <p className="wrap-names font-display text-[1.75rem] leading-tight">{current.name}</p>
                <p className="wrap-names text-ink-soft">{[current.group, current.place].filter(Boolean).join(" · ")}</p>
                <a
                  href={current.href[kind] ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    send(current);
                    // After the link has opened: moving on at once would swap its address.
                    setTimeout(() => step(1), 0);
                  }}
                  className="btn btn-whatsapp mt-4 min-h-[52px] w-full text-base"
                >
                  <WhatsAppIcon className="h-5 w-5" />
                  Open WhatsApp
                </a>
                <button type="button" onClick={() => step(0)} className="btn btn-secondary w-full">
                  <SkipForward className="h-5 w-5" aria-hidden="true" />
                  Skip this {entry}
                </button>
                <button type="button" onClick={stop} className="btn btn-quiet">
                  <X className="h-5 w-5" aria-hidden="true" />
                  Stop
                </button>
              </>
            ) : (
              <>
                <p role="status" className="font-display text-[1.5rem]">
                  {queue.sent} of {queue.ids.length} sent.
                </p>
                {queue.sent < queue.ids.length && <p className="text-ink-soft">The ones you skipped stay on your list.</p>}
                <button type="button" onClick={stop} className="btn btn-primary mt-2 w-full">
                  Done
                </button>
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
