"use client";

import { useState, useTransition } from "react";
import { CalendarDays, Save } from "lucide-react";
import { dateChangeNotes, MAX_PLAN, tripDates, tripLength } from "@/lib/trip";
import { Alert, Section } from "../../../../ui/kit";
import Modal, { ModalBody, ModalFooter } from "../../../../ui/Modal";
import { useFormAction } from "../../../../ui/useFormAction";
import { saveTrip, saveTripDates } from "./tripActions";

export interface TripFamilyReply {
  name: string;
  /** Dates they said yes to. */
  yes: string[];
  replied: boolean;
}

/** A trip's dates, place, food and a line for each day (the other kinds have Functions here). */
export default function TripSection({
  slug,
  range,
  days,
  venue,
  mapUrl,
  food,
  families,
}: {
  slug: string;
  range: string;
  days: { id: string; date: string; name: string; plan: string | null }[];
  venue: string | null;
  mapUrl: string | null;
  food: "both" | "veg" | "none";
  families: TripFamilyReply[];
}) {
  const [state, action, pending] = useFormAction(saveTrip.bind(null, slug), { keep: true });
  const [changing, setChanging] = useState(false);
  const [moved, setMoved] = useState<string | null>(null);
  return (
    <Section id="trip" className="mt-5" title="When and where">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="font-display text-[1.25rem] text-ink">{range}</span>
          <span className="block text-sm text-ink-soft">{tripLength(days[0].date, days[days.length - 1].date)?.text}</span>
        </p>
        <button type="button" onClick={() => (setMoved(null), setChanging(true))} aria-haspopup="dialog" className="btn btn-secondary">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
          Change the dates
        </button>
      </div>
      {moved && (
        <div className="mt-3">
          <Alert tone="success">{moved}</Alert>
        </div>
      )}
      {/* A new set of days starts the boxes again. */}
      <form key={days.map((d) => d.id).join()} onSubmit={action} className="mt-5 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="label">Where you&apos;re staying</span>
            <input name="venue" maxLength={200} defaultValue={venue ?? ""} className="input" />
          </label>
          <label className="block">
            <span className="label">Map link</span>
            <input name="mapUrl" maxLength={500} defaultValue={mapUrl ?? ""} placeholder="https://maps.app.goo.gl/…" className="input" />
          </label>
        </div>
        <fieldset>
          <legend className="text-base font-bold">What happens each day</legend>
          <p className="hint mb-3">A line for each day, if you like. Guests see it when they choose their days.</p>
          <div className="space-y-3">
            {days.map((d) => (
              <label key={d.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span className="w-24 font-bold">{d.name}</span>
                <input name={`plan_${d.id}`} aria-label={`Plan for ${d.name}`} maxLength={MAX_PLAN} defaultValue={d.plan ?? ""} placeholder="Plan (optional)" className="input min-w-0 flex-1 basis-56" />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block max-w-[18.75rem]">
          <span className="label">Food</span>
          <select name="food" defaultValue={food} className="input">
            <option value="both">Veg and non-veg</option>
            <option value="veg">Veg only</option>
            <option value="none">No food</option>
          </select>
        </label>
        {state && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
        <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
          <Save className="h-5 w-5" aria-hidden="true" />
          {pending ? "Saving…" : "Save changes"}
        </button>
      </form>
      {changing && <ChangeDates slug={slug} before={days.map((d) => d.date)} families={families} onClose={() => setChanging(false)} onSaved={(m) => (setChanging(false), setMoved(m))} />}
    </Section>
  );
}

function ChangeDates({ slug, before, families, onClose, onSaved }: { slug: string; before: string[]; families: TripFamilyReply[]; onClose: () => void; onSaved: (message: string) => void }) {
  const [first, setFirst] = useState(before[0]);
  const [last, setLast] = useState(before[before.length - 1]);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const length = tripLength(first, last);
  const notes = length?.ok ? dateChangeNotes(before, tripDates(first, last), families) : [];
  const same = first === before[0] && last === before[before.length - 1];

  const save = () =>
    start(async () => {
      const r = await saveTripDates(slug, first, last).catch(() => ({ ok: false, message: "Changing the dates failed. Please try again." }));
      if (r.ok) onSaved(r.message);
      else setError(r.message);
    });

  return (
    <Modal title="Change the dates" onClose={onClose}>
      <ModalBody>
        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="label">First day</span>
            <input
              type="date"
              value={first}
              onChange={(e) => {
                setError(null);
                setFirst(e.target.value);
                if (last < e.target.value) setLast(e.target.value);
              }}
              className="input"
            />
          </label>
          <label className="block min-w-0">
            <span className="label">Last day</span>
            <input type="date" min={first} value={last} onChange={(e) => (setError(null), setLast(e.target.value))} className="input" />
          </label>
        </div>
        <p role="status" className={`font-semibold ${length?.ok ? "text-kumkum" : "text-haldi-deep"}`}>
          {length?.text ?? "Choose both days."}
        </p>
        {length?.ok && same && <p className="text-ink-soft">No change to the days.</p>}
        {notes.map((n) => (
          <div key={n.title} className="rounded-[14px] bg-haldi-soft px-4 py-3">
            <p className="font-bold">{n.title}</p>
            <p>{n.detail}</p>
          </div>
        ))}
      </ModalBody>
      <ModalFooter error={error}>
        <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
          Cancel
        </button>
        <button type="button" onClick={save} disabled={busy || same || !length?.ok} className="btn btn-primary">
          {busy ? "Saving…" : "Save the dates"}
        </button>
      </ModalFooter>
    </Modal>
  );
}
