"use client";

import { useEffect, useState, useTransition } from "react";
import { many } from "@/lib/contacts";
import Modal, { ModalBody, ModalFooter } from "../../ui/Modal";
import { copyFromEvent, copyOptions, type CopyEvent } from "./actions";

/** Fills the contacts from an event's guest list. The event doesn't change. */
export default function CopyFromEvent({ onClose, onDone }: { onClose: () => void; onDone: (message: string | null, goTo?: string) => void }) {
  const [events, setEvents] = useState<CopyEvent[] | null>(null);
  const [slug, setSlug] = useState("");
  const [withGroups, setWithGroups] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let here = true;
    copyOptions()
      .then((r) => {
        if (!here) return;
        if (!r.ok) return setError(r.error);
        setEvents(r.events);
        setSlug(r.events[0]?.slug ?? "");
      })
      .catch(() => here && setError("Couldn't load your events. Close this and try again."));
    return () => {
      here = false;
    };
  }, []);

  const event = events?.find((e) => e.slug === slug);
  const nothing = !event || event.fresh === 0;
  const result = !event
    ? ""
    : event.fresh === 0
      ? `All ${event.saved} are already in your contacts.`
      : [
          `${many(event.fresh, "new contact", "new contacts")}.`,
          event.saved ? `${event.saved} already saved, skipped.` : "",
          event.repeated ? `${event.repeated} with the same mobile as another family, skipped.` : "",
        ]
          .filter(Boolean)
          .join(" ");
  const copy = () => {
    setError(null);
    start(async () => {
      const r = await copyFromEvent(slug, withGroups);
      if (r.ok) onDone(`${many(r.added, "contact", "contacts")} copied from ${event!.name}.`, "all");
      else setError(r.error);
    });
  };

  return (
    <Modal title="Copy from an event" onClose={onClose} width="max-w-[37.5rem]">
      <ModalBody>
        <p className="text-ink-soft">Copies names, mobiles, locations and guest counts. The event itself does not change.</p>
        {!events ? (
          !error && <p role="status">Looking at your events…</p>
        ) : events.length === 0 ? (
          <p className="font-semibold">None of your events has a guest list yet.</p>
        ) : (
          <fieldset className="min-w-0">
            <legend className="label">Which event?</legend>
            <div className="flex flex-col gap-2">
              {events.map((e) => (
                <label
                  key={e.slug}
                  className="flex min-h-[3.75rem] cursor-pointer items-center gap-3 rounded-[14px] border-2 border-line bg-card px-4 py-2 has-checked:border-kumkum has-checked:bg-kumkum-soft"
                >
                  <input type="radio" name="event" checked={e.slug === slug} onChange={() => setSlug(e.slug)} className="h-[22px] w-[22px] shrink-0 accent-kumkum" />
                  <span className="min-w-0">
                    <span className="wrap-names block font-semibold">{e.name}</span>
                    <span className="hint block">{e.line}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {event?.groups && (
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input type="checkbox" checked={withGroups} onChange={(e) => setWithGroups(e.target.checked)} className="h-[22px] w-[22px] shrink-0 accent-kumkum" />
            <span className="min-w-0">
              <span className="block font-semibold">Copy its groups too</span>
              <span className="block text-sm text-ink-soft">{event.groups}</span>
            </span>
          </label>
        )}
      </ModalBody>
      <ModalFooter error={error}>
        <p role="status" className="text-sm font-semibold max-sm:basis-full sm:flex-1">
          {result}
        </p>
        <button type="button" onClick={onClose} className="btn btn-secondary">
          {events && nothing ? "Close" : "Cancel"}
        </button>
        {!nothing && (
          <button type="button" onClick={copy} disabled={pending} className="btn btn-primary">
            {pending ? "Copying…" : `Copy ${many(event.fresh, "contact", "contacts")}`}
          </button>
        )}
      </ModalFooter>
    </Modal>
  );
}
