"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { DetailBox } from "@/lib/guestDetails";
import { displayPhone } from "@/lib/outreach";
import { COUNTRIES, joinPhone, splitPhone } from "@/lib/phone";
import { saveDetailsAction } from "../groupActions";

export interface FamilyDetails {
  id: string;
  name: string;
  mobile: string | null;
  location: string;
  emails: string;
}

/** The boxes of one family, as typed. */
interface Boxes {
  iso: string;
  local: string;
  location: string;
  emails: string;
}

const saved = (f: FamilyDetails): Boxes => ({ ...splitPhone(f.mobile), location: f.location, emails: f.emails });

/** What differs from what is saved; null: nothing. */
function changeOf(f: FamilyDetails, now: Boxes): DetailBox | null {
  const was = saved(f);
  const phone = (b: Boxes) => joinPhone(b.iso, b.local);
  const c: DetailBox = { id: f.id };
  if (phone(now) !== phone(was)) c.mobile = phone(now);
  if (now.location.trim() !== was.location) c.location = now.location;
  if (now.emails.trim() !== was.emails) c.emails = now.emails;
  return Object.keys(c).length > 1 ? c : null;
}

// Laptops: a row of boxes per family under one line of headings. Phones: a line
// per family that opens its three boxes.
const ROW = "xl:grid xl:grid-cols-[minmax(0,1fr)_16.5rem_minmax(0,1.1fr)_minmax(0,1.7fr)] xl:items-center xl:gap-3";
const LABEL = "mb-1 block text-sm font-semibold xl:sr-only";

export default function DetailsList({ slug, families }: { slug: string; families: FamilyDetails[] }) {
  // Only what was typed since the last save.
  const [typed, setTyped] = useState<Record<string, Boxes>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const changes = families.flatMap((f) => (typed[f.id] && changeOf(f, typed[f.id])) || []);

  return (
    <form
      noValidate
      className="card max-w-6xl p-[18px] sm:p-[22px]"
      onSubmit={(e) => {
        e.preventDefault();
        setSaid(null);
        if (!changes.length) return setSaid({ ok: true, text: "Nothing to save." });
        start(async () => {
          const r = await saveDetailsAction(slug, changes).catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
          if (r.ok) {
            setTyped({});
            setOpen(null);
          }
          setSaid({ ok: r.ok, text: r.ok ? r.message : r.error });
        });
      }}
    >
      <p className="mb-3.5">Whoever signs in with one of these emails goes straight in. For two people in a family, put a comma between the emails.</p>
      {families.length === 0 && <p>Nobody is on the guest list yet.</p>}
      {families.length > 0 && (
        <div aria-hidden="true" className={`hidden pb-2 text-sm font-semibold text-ink-soft ${ROW}`}>
          <span>Family</span>
          <span>Mobile</span>
          <span>Location</span>
          <span>Email</span>
        </div>
      )}
      <ul>
        {families.map((f) => {
          const now = typed[f.id] ?? saved(f);
          const set = (part: Partial<Boxes>) => (setTyped({ ...typed, [f.id]: { ...now, ...part } }), setSaid(null));
          const isOpen = open === f.id;
          const mobile = joinPhone(now.iso, now.local);
          return (
            <li key={f.id} className={`border-t border-line py-2.5 ${ROW}`}>
              <span className="wrap-names hidden font-semibold xl:block">{f.name}</span>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.id)} className="flex min-h-11 w-full items-center gap-3 text-left xl:hidden">
                <span className="min-w-0 flex-1">
                  <span className="wrap-names block font-semibold">
                    {f.name}
                    {typed[f.id] && changeOf(f, now) && <span className="ml-2 text-sm font-semibold text-haldi-deep">Not saved</span>}
                  </span>
                  {!isOpen && (
                    <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">
                      <span className="block">
                        {mobile ? displayPhone(mobile) : "No mobile"} · {now.location.trim() || "No location"}
                      </span>
                      {now.emails.trim() || <span className="font-semibold text-haldi-deep">No email</span>}
                    </span>
                  )}
                </span>
                <ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              <div className={`${isOpen ? "grid" : "hidden"} gap-3 pb-2 pt-1 xl:contents`}>
                <div>
                  <label htmlFor={`m-${f.id}`} className={LABEL}>
                    Mobile
                  </label>
                  <div className="flex gap-2">
                    <select value={now.iso} onChange={(e) => set({ iso: e.target.value })} aria-label={`${f.name}: country code`} className="input w-[6.5rem] shrink-0 px-2">
                      {COUNTRIES.map((c) => (
                        <option key={c.iso} value={c.iso}>
                          +{c.code} {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      id={`m-${f.id}`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      aria-label={`${f.name}: mobile`}
                      placeholder="Mobile"
                      value={now.local}
                      onChange={(e) => set({ local: e.target.value })}
                      className="input min-w-0 flex-1"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor={`l-${f.id}`} className={LABEL}>
                    Location
                  </label>
                  <input
                    id={`l-${f.id}`}
                    type="text"
                    autoComplete="off"
                    maxLength={80}
                    aria-label={`${f.name}: location`}
                    placeholder="Location"
                    value={now.location}
                    onChange={(e) => set({ location: e.target.value })}
                    className="input w-full"
                  />
                </div>
                <div>
                  <label htmlFor={`e-${f.id}`} className={LABEL}>
                    Email
                  </label>
                  <input
                    id={`e-${f.id}`}
                    type="text"
                    inputMode="email"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={`${f.name}: email`}
                    placeholder="Email"
                    value={now.emails}
                    onChange={(e) => set({ emails: e.target.value })}
                    className="input w-full"
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-20 z-10 -mx-[18px] -mb-[18px] flex flex-wrap items-center gap-2 rounded-b-[1.25rem] border-t border-line bg-card px-[18px] py-3 sm:-mx-[22px] sm:-mb-[22px] sm:px-[22px] lg:bottom-0">
        {said && (
          <p role={said.ok ? "status" : "alert"} className={`w-full font-semibold ${said.ok ? "text-kumkum" : "text-danger"}`}>
            {said.text}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Saving…" : "Save"}
        </button>
        <Link href={`/host/e/${slug}/whatsapp`} className="btn btn-secondary">
          {said?.ok ? "Done" : "Cancel"}
        </Link>
      </div>
    </form>
  );
}
