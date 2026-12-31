"use client";

import { useState, useTransition, type FormEvent } from "react";
import { inGroup, many, matchesSearch, MAX_GROUP_NAME, type Contact, type ContactGroup } from "@/lib/contacts";
import Modal, { ModalBody, ModalFooter } from "../../ui/Modal";
import { deleteGroupAction, saveGroupAction } from "./actions";
import DeleteButtons from "./DeleteButtons";

/** Name a group and tick who is in it. */
export default function GroupForm({
  group,
  groups,
  contacts,
  onClose,
  onDone,
}: {
  group: ContactGroup | null;
  groups: ContactGroup[];
  contacts: Contact[];
  onClose: () => void;
  onDone: (message: string, goTo?: string) => void;
}) {
  const [name, setName] = useState(group?.name ?? "");
  const [ticked, setTicked] = useState(() => new Set(group ? contacts.filter((c) => inGroup(c, group.id)).map((c) => c.id) : []));
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  const flip = (id: string) => {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    setTicked(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveGroupAction(group?.id ?? null, name, [...ticked]);
      if (r.ok) onDone(`${r.group.name} saved with ${many(ticked.size, "contact", "contacts")}.`, r.group.id);
      else setError(r.error);
    });
  };
  const remove = () =>
    start(async () => {
      const r = await deleteGroupAction(group!.id);
      if (r.ok) onDone("Group deleted. Its contacts are still in your list.", "all");
      else setError(r.error);
    });
  const shown = contacts.filter((c) => matchesSearch(c, query));

  return (
    <Modal title={group ? "Edit group" : "New group"} onClose={onClose} width="max-w-[35rem]">
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <ModalBody>
          <label className="block">
            <span className="label">Group name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_GROUP_NAME} placeholder="e.g. Cricket club" autoFocus={!group} className="input" />
          </label>
          {contacts.length > 0 ? (
            <fieldset className="min-w-0">
              <legend className="label">
                Who is in it? <span className="font-normal text-ink-soft">{ticked.size} ticked</span>
              </legend>
              {contacts.length > 10 && (
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  // Enter must not save the group half way through a search.
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  aria-label="Find a contact to tick"
                  placeholder="Search name, mobile, location"
                  className="input mb-2"
                />
              )}
              <div className="max-h-[21rem] overflow-y-auto rounded-[14px] border border-line">
                {shown.map((c) => (
                  <label key={c.id} className="flex min-h-[3.25rem] cursor-pointer items-center gap-3 border-b border-line px-3.5 py-1.5 last:border-b-0">
                    <input type="checkbox" checked={ticked.has(c.id)} onChange={() => flip(c.id)} className="h-[22px] w-[22px] shrink-0 accent-kumkum" />
                    <span className="min-w-0">
                      <span className="wrap-names block font-semibold">{c.nameEn}</span>
                      <span className="hint block">
                        {[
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
                  </label>
                ))}
                {shown.length === 0 && <p className="p-7 text-center text-ink-soft">Nobody here matches.</p>}
              </div>
              <p className="hint mt-2">A contact can be in more than one group.</p>
            </fieldset>
          ) : (
            <p className="text-ink-soft">You have no contacts yet. Save the group, then add people to it.</p>
          )}
        </ModalBody>
        <ModalFooter error={error}>
          {asking ? (
            <DeleteButtons question="Delete this group? Its contacts stay in your list." pending={pending} onKeep={() => setAsking(false)} onDelete={remove} />
          ) : (
            <>
              {group && (
                <button type="button" onClick={() => setAsking(true)} className="btn btn-quiet text-danger! max-sm:order-last max-sm:basis-full sm:mr-auto">
                  Delete group
                </button>
              )}
              <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
                Cancel
              </button>
              <button type="submit" disabled={pending} className="btn btn-primary">
                {pending ? "Saving…" : "Save group"}
              </button>
            </>
          )}
        </ModalFooter>
      </form>
    </Modal>
  );
}
