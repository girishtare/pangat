"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { inGroup, many, matchesSearch, type Contact, type ContactGroup } from "@/lib/contacts";
import { displayPhone } from "@/lib/outreach";
import { Alert } from "../../ui/kit";
import ContactForm from "./ContactForm";
import CopyFromEvent from "./CopyFromEvent";
import GroupForm from "./GroupForm";

const STEP = 100;

type Open = { kind: "contact"; contact: Contact | null } | { kind: "group"; group: ContactGroup | null } | { kind: "copy" } | null;

/** The host's contacts, with their groups on the left (pills on phones). */
export default function ContactsBoard({ contacts, groups }: { contacts: Contact[]; groups: ContactGroup[] }) {
  // A group's id, "all", or "" for contacts in no group.
  const [picked, setPicked] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(STEP);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<string | null>(null);

  const ungrouped = contacts.filter((c) => inGroup(c, "")).length;
  const group = groups.find((g) => g.id === picked) ?? null;
  // The group may have been deleted, or the last ungrouped contact given a group.
  const at = group ? group.id : picked === "" && ungrouped > 0 ? "" : "all";
  const mine = at === "all" ? contacts : contacts.filter((c) => inGroup(c, at));
  const found = mine.filter((c) => matchesSearch(c, query));
  const rows = found.slice(0, limit);
  const people = mine.reduce((n, c) => n + (c.guestCount ?? 0), 0);
  const tabs = [
    { id: "all", name: "All contacts", count: contacts.length },
    ...groups.map((g) => ({ id: g.id, name: g.name, count: contacts.filter((c) => inGroup(c, g.id)).length })),
    ...(ungrouped > 0 ? [{ id: "", name: "Not in a group", count: ungrouped }] : []),
  ];
  const groupNames = (c: Contact) => groups.filter((g) => c.groupIds.includes(g.id));

  const show = (what: Open) => {
    setToast(null);
    setOpen(what);
  };
  const done = (message: string | null, goTo?: string) => {
    setOpen(null);
    setToast(message);
    if (goTo !== undefined) choose(goTo);
  };
  const choose = (id: string) => {
    setPicked(id);
    setQuery("");
    setLimit(STEP);
  };

  const first = contacts.length === 0 && groups.length === 0;
  const addContact = (className: string) => (
    <button type="button" onClick={() => show({ kind: "contact", contact: null })} className={`btn ${className}`}>
      <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
      Add a contact
    </button>
  );
  const tags = (c: Contact) => (
    <span className="flex flex-wrap gap-1">
      {groupNames(c).map((g) => (
        <span key={g.id} className="badge badge-no max-w-full whitespace-normal [overflow-wrap:anywhere]">
          {g.name}
        </span>
      ))}
    </span>
  );
  const mobile = (c: Contact) =>
    c.mobile ? <span className="whitespace-nowrap tabular-nums">{displayPhone(c.mobile)}</span> : <span className="font-semibold text-haldi-deep">No mobile</span>;
  // The language isn't stored, only that it is the host's second one: Marathi and Hindi share the script.
  const second = (c: Contact) => c.nameMr && <span className="wrap-names block text-sm font-normal text-ink-soft">{c.nameMr}</span>;
  const edit = (c: Contact) => (
    <button type="button" onClick={() => show({ kind: "contact", contact: c })} aria-label={`Edit ${c.nameEn}`} className="btn btn-quiet btn-sm w-11 shrink-0">
      <Pencil className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
    </button>
  );
  const editGroup = group && (
    <button type="button" onClick={() => show({ kind: "group", group })} className="btn btn-quiet btn-sm">
      <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
      Edit group
    </button>
  );
  const summary = `${many(mine.length, "contact", "contacts")}${people ? `, usually ${many(people, "person", "people")}` : ""}`;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight text-ink sm:text-[2.125rem]">Contacts</h1>
          <p className="mt-1 text-ink-soft">Save people once and invite them to any event. Only you see this list.</p>
        </div>
        {!first && (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button type="button" onClick={() => show({ kind: "copy" })} className="btn btn-secondary max-sm:px-2">
              Copy from an event
            </button>
            {addContact("btn-primary max-sm:px-2")}
          </div>
        )}
      </div>

      {toast && (
        <div className="mt-5">
          <Alert tone="success">{toast}</Alert>
        </div>
      )}

      {first ? (
        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          <div className="card flex flex-col items-start gap-1.5 p-5">
            <p className="text-base font-semibold">Already have a guest list here?</p>
            <p className="mb-2 flex-1 text-ink-soft">Bring its families across, with their groups.</p>
            <button type="button" onClick={() => show({ kind: "copy" })} className="btn btn-primary">
              Copy from an event
            </button>
          </div>
          <div className="card flex flex-col items-start gap-1.5 p-5">
            <p className="text-base font-semibold">Starting fresh?</p>
            <p className="mb-2 flex-1 text-ink-soft">Add one family or person at a time.</p>
            {addContact("btn-secondary")}
          </div>
        </div>
      ) : (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label="Groups" className="flex flex-wrap gap-2 lg:block lg:rounded-[1.25rem] lg:border lg:border-line lg:bg-card lg:p-3">
            <p className="mx-3.5 mb-2 mt-1 hidden text-[0.8125rem] font-semibold text-ink-soft lg:block">Groups</p>
            {tabs.map((t) => (
              <button
                key={t.id || "none"}
                type="button"
                onClick={() => (setToast(null), choose(t.id))}
                aria-current={t.id === at ? "true" : undefined}
                className={`flex min-h-11 min-w-0 cursor-pointer items-center justify-between gap-2 px-4 py-1.5 text-left font-semibold max-lg:rounded-[14px] max-lg:border-2 lg:w-full lg:gap-3 lg:rounded-xl lg:px-3.5 ${
                  t.id === at
                    ? "max-lg:border-kumkum max-lg:bg-kumkum-soft max-lg:text-kumkum lg:bg-kumkum lg:text-white"
                    : "max-lg:border-line max-lg:bg-card lg:hover:bg-sand-soft"
                }`}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{t.name}</span>
                <span className="tabular-nums max-lg:font-normal">{t.count.toLocaleString("en-IN")}</span>
              </button>
            ))}
            <button type="button" onClick={() => show({ kind: "group", group: null })} className="btn btn-secondary btn-sm text-[0.9375rem] lg:mt-3 lg:w-full">
              <Plus className="h-5 w-5" aria-hidden="true" />
              New group
            </button>
          </nav>

          <section aria-label="Contacts" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 max-sm:order-2 max-sm:w-full">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="min-w-0 font-display text-[1.3125rem] leading-[1.3] text-ink">{tabs.find((t) => t.id === at)?.name}</h2>
                  {editGroup}
                </div>
                <p className="text-sm text-ink-soft">{summary}</p>
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => (setQuery(e.target.value), setLimit(STEP))}
                aria-label="Search contacts"
                placeholder="Search name, mobile, location"
                className="input sm:w-80"
              />
            </div>

            {rows.length === 0 ? (
              <div className="card mt-3.5 flex flex-col items-center gap-3 px-6 py-9 text-center">
                {mine.length > 0 ? (
                  <p className="text-ink-soft">Nobody here matches that search.</p>
                ) : contacts.length === 0 ? (
                  <>
                    <p className="font-display text-[1.25rem]">No contacts yet</p>
                    {addContact("btn-primary")}
                  </>
                ) : (
                  <>
                    <p className="font-display text-[1.25rem]">Nobody in this group yet</p>
                    <button type="button" onClick={() => show({ kind: "group", group })} className="btn btn-primary">
                      Choose contacts
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="card mt-3.5 hidden overflow-x-auto lg:block">
                  <table className="table-p [&_td]:text-left [&_th]:text-left">
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Mobile</th>
                        <th scope="col">Location</th>
                        <th scope="col" className="text-center!">
                          Usual count
                        </th>
                        <th scope="col">Groups</th>
                        <th scope="col" className="text-center!">
                          Edit
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((c) => (
                        <tr key={c.id}>
                          <td className="max-w-[18rem] text-[0.9375rem] font-semibold">
                            <span className="wrap-names">{c.nameEn}</span>
                            {second(c)}
                          </td>
                          <td>{mobile(c)}</td>
                          <td className="max-w-[11rem]">{c.location}</td>
                          <td className="text-center!">{c.guestCount}</td>
                          <td className="max-w-[14rem]">{tags(c)}</td>
                          <td className="py-1! text-center!">{edit(c)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-3.5 space-y-2.5 lg:hidden">
                  {rows.map((c) => (
                    <li key={c.id} className="card flex items-start gap-1 py-3 pl-4 pr-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-semibold">
                          <span className="wrap-names">{c.nameEn}</span>
                          {second(c)}
                        </p>
                        <p className="mt-0.5 text-sm">{mobile(c)}</p>
                        <p className="mb-2 text-sm text-ink-soft">{[c.location, c.guestCount ? `usually ${c.guestCount}` : ""].filter(Boolean).join(" · ")}</p>
                        {tags(c)}
                      </div>
                      {edit(c)}
                    </li>
                  ))}
                </ul>
                {found.length > rows.length && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => setLimit(limit + STEP)} className="btn btn-secondary btn-sm">
                      Show more
                    </button>
                    <span className="hint">
                      Showing {rows.length} of {found.length.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {open?.kind === "contact" && <ContactForm contact={open.contact} groups={groups} startIn={group?.id ?? null} onClose={() => setOpen(null)} onDone={done} />}
      {open?.kind === "group" && <GroupForm group={open.group} groups={groups} contacts={contacts} onClose={() => setOpen(null)} onDone={done} />}
      {open?.kind === "copy" && <CopyFromEvent onClose={() => setOpen(null)} onDone={done} />}
    </>
  );
}
