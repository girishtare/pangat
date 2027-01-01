"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Users, X } from "lucide-react";
import { inGroup, many, toggleGroup } from "@/lib/contacts";
import { entryWords } from "@/lib/inviteFor";
import { SIDE_NAME } from "@/lib/sides";
import type { Side } from "@/lib/types";
import { Alert } from "../../../../ui/kit";
import Modal, { ModalBody, ModalFooter } from "../../../../ui/Modal";
import { addFromContacts, contactsForEvent, type PickContact } from "./contactActions";
import GroupPicker, { type GroupChoice } from "./GroupPicker";

interface Props {
  slug: string;
  functions: { id: string; name: string }[];
  isOwner: boolean;
  /** Each invitation is for one person: usual guest counts aren’t used. */
  one?: boolean;
  /** A wedding asks for the side (`side`: the only one this co-owner may add to). Others may have groups; null: a get-together, which asks nothing. */
  placing: { kind: "sides"; side: Side | null } | { kind: "groups"; groups: GroupChoice[] } | null;
}

/** Guest list → Add from contacts (owner, 31 Dec): whole groups or single people, copied into the event. */
export default function AddFromContacts(props: Props) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ contacts: PickContact[]; groups: GroupChoice[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Fetched when opened, so the guest list itself doesn't carry every contact.
  const show = async () => {
    setOpen(true);
    setList(null);
    setFailed(null);
    setDone(null);
    try {
      const r = await contactsForEvent(props.slug);
      if (r.ok) setList(r);
      else setFailed(r.error);
    } catch {
      setFailed("Couldn't load your contacts. Close this and try again.");
    }
  };
  const close = () => setOpen(false);

  return (
    <>
      <button type="button" onClick={show} aria-haspopup="dialog" className="btn btn-secondary">
        <Users className="h-5 w-5" aria-hidden="true" />
        Add from contacts
      </button>
      {open && (
        <Modal title="Add from contacts" onClose={close} width="max-w-[43.75rem]">
          {list && list.contacts.length > 0 ? (
            <Picker {...props} {...list} onClose={close} onDone={(message) => (setOpen(false), setDone(message))} />
          ) : (
            <ModalBody>
              {failed ? (
                <p role="alert" className="font-semibold text-danger">
                  {failed}
                </p>
              ) : !list ? (
                <p role="status">Loading your contacts…</p>
              ) : (
                <>
                  <p>You have no contacts yet. Save people there once, then add them to any event from here.</p>
                  <Link href="/host/contacts" className="btn btn-primary self-start">
                    Go to Contacts
                  </Link>
                </>
              )}
            </ModalBody>
          )}
        </Modal>
      )}
      {done &&
        createPortal(
          <div className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-lg lg:bottom-4">
            <Alert tone="success">
              <span className="flex items-start justify-between gap-3">
                <span>{done}</span>
                <button type="button" onClick={() => setDone(null)} aria-label="Dismiss" className="-m-2 inline-flex h-10 w-10 shrink-0 items-center justify-center">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </span>
            </Alert>
          </div>,
          document.body,
        )}
    </>
  );
}

function Picker({
  slug,
  functions,
  isOwner,
  one = false,
  placing,
  contacts,
  groups,
  onClose,
  onDone,
}: Props & { contacts: PickContact[]; groups: GroupChoice[]; onClose: () => void; onDone: (message: string) => void }) {
  const [sel, setSel] = useState<{ groups: string[]; ticked: string[] }>({ groups: [], ticked: [] });
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const ticked = new Set(sel.ticked);
  const q = query.trim().toLowerCase();
  // A search looks through everyone; otherwise the ticked groups and people.
  const shown = contacts.filter((c) =>
    q
      ? c.name.toLowerCase().includes(q) || (c.nameMr ?? "").includes(query.trim()) || (c.location ?? "").toLowerCase().includes(q)
      : sel.groups.length === 0 || ticked.has(c.id) || sel.groups.some((g) => inGroup(c, g)),
  );
  const picked = contacts.filter((c) => ticked.has(c.id));
  const [entry, entries] = entryWords(one);
  const people = one ? 0 : picked.reduce((n, c) => n + (c.count ?? 0), 0);
  const uncounted = picked.filter((c) => c.count === null).length;
  const repeated = picked.filter((c) => sel.groups.filter((g) => inGroup(c, g)).length > 1);
  const tabs = [...groups, ...(contacts.some((c) => inGroup(c, "")) ? [{ id: "", name: "Not in a group" }] : [])];
  // One group ticked and the event has a group of that name: start there.
  const only = sel.groups.length === 1 ? groups.find((g) => g.id === sel.groups[0]) : undefined;
  const match = only && placing?.kind === "groups" ? (placing.groups.find((g) => g.name.toLowerCase() === only.name.toLowerCase())?.id ?? null) : null;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const r = await addFromContacts(slug, {
        contactIds: sel.ticked,
        groupId: String(data.get("group") ?? "") || null,
        side: String(data.get("side") ?? "") || null,
        functionIds: functions.length === 1 ? [functions[0].id] : data.getAll("functions").map(String),
      });
      if (!r.ok) return setError(r.error);
      onDone(`${many(r.added, entry, entries)} added, each with its own link and code. Nothing has been sent yet.${r.note ? ` ${r.note}` : ""}`);
    });
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <ModalBody>
        {groups.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="label">Tick whole groups</legend>
            <div className="flex flex-wrap gap-2">
              {tabs.map((g) => (
                <label key={g.id || "none"} className="choice choice-check min-h-11">
                  <input
                    type="checkbox"
                    checked={sel.groups.includes(g.id)}
                    onChange={() => {
                      setSel(toggleGroup(contacts, sel, g.id));
                      setQuery("");
                    }}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {g.name} <span className="font-normal">{contacts.filter((c) => inGroup(c, g.id)).length}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="block">
          <span className="label">{groups.length > 0 ? "Or pick people one by one" : "Tick who to add"}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // Enter must not add people half way through a search.
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="Search all contacts by name or location"
            className="input"
          />
        </label>
        <div className="h-[13rem] shrink-0 overflow-y-auto rounded-[14px] border border-line sm:h-[15rem]" role="group" aria-label="Contacts">
          {shown.map((c) => (
            <label key={c.id} className={`flex min-h-14 items-center gap-3 border-b border-line px-3.5 py-1.5 last:border-b-0 ${c.there ? "bg-sand-soft text-ink-soft" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                checked={c.there || ticked.has(c.id)}
                disabled={c.there}
                onChange={() => setSel({ ...sel, ticked: ticked.has(c.id) ? sel.ticked.filter((id) => id !== c.id) : [...sel.ticked, c.id] })}
                className="h-[22px] w-[22px] shrink-0 accent-kumkum"
              />
              <span className="min-w-0 flex-1">
                <span className="wrap-names block font-semibold">{c.name}</span>
                <span className="hint block">
                  {[
                    c.hasMobile ? "" : "No mobile",
                    c.location,
                    groups
                      .filter((g) => c.groupIds.includes(g.id))
                      .map((g) => g.name)
                      .join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {c.there ? (
                <span className="text-right text-[0.8125rem] font-semibold">On the list</span>
              ) : (
                !one && c.count !== null && (
                  <span className="whitespace-nowrap text-sm">
                    <span className="text-ink-soft">usually</span> {c.count}
                  </span>
                )
              )}
            </label>
          ))}
          {shown.length === 0 && <p className="p-7 text-center text-ink-soft">Nobody here matches.</p>}
        </div>
        {one && <p className="-mt-1.5 text-sm text-ink-soft">Each one you tick is one person, even if the contact usually brings more.</p>}
        {repeated.length > 0 && (
          <p role="status" className="-mt-1.5 text-sm font-semibold text-haldi-deep">
            {repeated.length === 1
              ? `${repeated[0].name}: in more than one of these groups, added once.`
              : `${repeated.length} contacts are in more than one of these groups. Each is added once.`}
          </p>
        )}
        {placing?.kind === "groups" && <GroupPicker slug={slug} groups={placing.groups} selected={match} isOwner={isOwner} legend="Put them in one of this event’s groups" />}
        {placing?.kind === "sides" &&
          (placing.side ? (
            <p>
              They are added to the <strong>{SIDE_NAME[placing.side]}</strong> (yours).
            </p>
          ) : (
            <fieldset className="min-w-0">
              <legend className="label">Side</legend>
              <div className="flex flex-wrap gap-2">
                {(["bride", "groom"] as const).map((s) => (
                  <label key={s} className="choice relative min-h-11">
                    <input type="radio" name="side" value={s} required /> {SIDE_NAME[s]}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        {functions.length > 1 && (
          <fieldset className="min-w-0">
            <legend className="label">Invited to</legend>
            <div className="flex flex-wrap gap-2">
              {functions.map((f) => (
                <label key={f.id} className="choice choice-check min-h-11">
                  <input type="checkbox" name="functions" value={f.id} defaultChecked /> {f.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </ModalBody>
      <ModalFooter error={error}>
        <p role="status" className="font-semibold max-sm:basis-full sm:flex-1">
          {picked.length === 0
            ? "Nobody ticked"
            : `${many(picked.length, entry, entries)}${people ? `, ${many(people, "person", "people")}` : ""}${people && uncounted ? ` and ${uncounted} without a count` : ""}`}
        </p>
        <button type="button" onClick={onClose} className="btn btn-secondary">
          Cancel
        </button>
        <button type="submit" disabled={pending || picked.length === 0} className="btn btn-primary">
          {pending ? "Adding…" : picked.length ? `Add ${many(picked.length, entry, entries)}` : `Add ${entries}`}
        </button>
      </ModalFooter>
    </form>
  );
}
