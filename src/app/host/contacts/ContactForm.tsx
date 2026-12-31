"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { MAX_GROUP_NAME, type Contact, type ContactGroup } from "@/lib/contacts";
import Modal, { ModalBody, ModalFooter } from "../../ui/Modal";
import PhoneInput from "../../ui/PhoneInput";
import { deleteContactAction, saveContactAction, saveGroupAction } from "./actions";
import DeleteButtons from "./DeleteButtons";

const optional = <span className="font-normal text-ink-soft">(optional)</span>;

/** Add or edit a contact, and tick its groups; a new group can be made in place. */
export default function ContactForm({
  contact,
  groups,
  startIn,
  onClose,
  onDone,
}: {
  contact: Contact | null;
  groups: ContactGroup[];
  /** The group on screen: a new contact starts in it. */
  startIn: string | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [ticked, setTicked] = useState<string[]>(contact ? contact.groupIds : startIn ? [startIn] : []);
  const [added, setAdded] = useState<ContactGroup[]>([]);
  const [newGroup, setNewGroup] = useState<string | null>(null); // the name being typed
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const all = [...groups, ...added.filter((a) => !groups.some((g) => g.id === a.id))];

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const r = await saveContactAction(contact?.id ?? null, data);
      if (r.ok) onDone(`${r.name} saved.`);
      else setError(r.error);
    });
  };
  const addGroup = () => {
    const name = (newGroup ?? "").replace(/\s+/g, " ").trim();
    // Already there: tick it.
    const same = all.find((g) => g.name.toLowerCase() === name.toLowerCase());
    setError(null);
    if (same) {
      setTicked((t) => [...new Set([...t, same.id])]);
      setNewGroup(null);
      return;
    }
    start(async () => {
      const r = await saveGroupAction(null, name, []);
      if (!r.ok) return setError(r.error);
      setAdded((a) => [...a, r.group]);
      setTicked((t) => [...t, r.group.id]);
      setNewGroup(null);
    });
  };
  const remove = () =>
    start(async () => {
      const r = await deleteContactAction(contact!.id);
      if (r.ok) onDone(`${contact!.nameEn} deleted from your contacts. Events they are on have not changed.`);
      else setError(r.error);
    });

  return (
    <Modal title={contact ? "Edit contact" : "Add a contact"} onClose={onClose} width="max-w-[42.5rem]">
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <ModalBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Name</span>
              <input name="name" required maxLength={120} defaultValue={contact?.nameEn} placeholder="Family or person" autoFocus={!contact} className="input" />
            </label>
            <label className="block">
              <span className="label">Name in Marathi or Hindi {optional}</span>
              <input name="nameMr" maxLength={120} defaultValue={contact?.nameMr ?? ""} placeholder="जोशी परिवार" className="input" />
            </label>
            <label className="block min-w-0">
              <span className="label">
                Mobile <span className="font-normal text-ink-soft">(for WhatsApp)</span>
              </span>
              <PhoneInput name="mobile" label="Mobile" defaultValue={contact?.mobile} />
            </label>
            <label className="block">
              <span className="label">Email {optional}</span>
              <input name="email" type="text" inputMode="email" autoCapitalize="none" autoComplete="off" defaultValue={contact?.emails.join(", ")} placeholder="name@example.com" className="input" />
              <span className="hint mt-1.5 block">It goes with them to your next get-together or trip, so they can sign in from the group link.</span>
            </label>
            <label className="block">
              <span className="label">Location {optional}</span>
              <input name="location" maxLength={80} defaultValue={contact?.location ?? ""} placeholder="e.g. Borivali, Mumbai" className="input" />
            </label>
          </div>
          <label className="block">
            <span className="label">Usual guest count {optional}</span>
            <input name="count" type="number" min={1} max={30} defaultValue={contact?.guestCount ?? ""} placeholder="4" className="input w-28!" />
            <span className="hint mt-1.5 block">Fills in Guest Count when you invite them. You can change it for each event.</span>
          </label>
          <fieldset className="min-w-0">
            <legend className="label">
              Groups <span className="font-normal text-ink-soft">(tick any that fit)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {all.map((g) => (
                <label key={g.id} className="choice choice-check min-h-11">
                  <input
                    type="checkbox"
                    name="groups"
                    value={g.id}
                    checked={ticked.includes(g.id)}
                    onChange={(e) => setTicked(e.target.checked ? [...ticked, g.id] : ticked.filter((x) => x !== g.id))}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{g.name}</span>
                </label>
              ))}
              {newGroup === null && (
                <button type="button" onClick={() => setNewGroup("")} className="btn btn-secondary min-h-11">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  New group
                </button>
              )}
            </div>
            {newGroup !== null && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <input
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value)}
                  // Enter adds the group; it must not save the contact.
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (!pending) addGroup();
                  }}
                  maxLength={MAX_GROUP_NAME}
                  aria-label="New group name"
                  placeholder="Group name"
                  className="input min-w-0 flex-[1_1_11rem]"
                  autoFocus
                />
                <button type="button" onClick={addGroup} disabled={pending} className="btn btn-primary">
                  Add it
                </button>
                <button type="button" onClick={() => (setNewGroup(null), setError(null))} className="btn btn-secondary">
                  Cancel
                </button>
              </div>
            )}
          </fieldset>
        </ModalBody>
        <ModalFooter error={error}>
          {asking ? (
            <DeleteButtons question="Delete this contact? Events they are already on do not change." pending={pending} onKeep={() => setAsking(false)} onDelete={remove} />
          ) : (
            <>
              {contact && (
                <button type="button" onClick={() => setAsking(true)} className="btn btn-quiet text-danger! max-sm:order-last max-sm:basis-full sm:mr-auto">
                  Delete contact
                </button>
              )}
              <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
                Cancel
              </button>
              <button type="submit" disabled={pending} className="btn btn-primary">
                {pending ? "Saving…" : "Save contact"}
              </button>
            </>
          )}
        </ModalFooter>
      </form>
    </Modal>
  );
}
