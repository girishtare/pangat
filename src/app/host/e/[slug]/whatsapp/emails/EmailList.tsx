"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveEmailsAction } from "../groupActions";

export default function EmailList({ slug, families }: { slug: string; families: { id: string; name: string; value: string }[] }) {
  // Only what was typed since the last save.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const changed = families.filter((f) => typed[f.id] !== undefined && typed[f.id].trim() !== f.value);

  return (
    <form
      noValidate
      className="card max-w-3xl p-[18px] sm:p-[22px]"
      onSubmit={(e) => {
        e.preventDefault();
        setSaid(null);
        if (!changed.length) return setSaid({ ok: true, text: "Nothing to save." });
        start(async () => {
          const r = await saveEmailsAction(slug, changed.map((f) => ({ id: f.id, value: typed[f.id] }))).catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
          if (r.ok) setTyped({});
          setSaid({ ok: r.ok, text: r.ok ? r.message : r.error });
        });
      }}
    >
      <p className="mb-3.5">Whoever signs in with one of these goes straight in. For two people in a family, put a comma between the emails.</p>
      <ul>
        {families.map((f) => (
          <li key={f.id} className="border-t border-line py-2.5">
            <label className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="wrap-names w-full font-semibold sm:w-48">{f.name}</span>
              <input
                type="text"
                inputMode="email"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                placeholder="Email"
                value={typed[f.id] ?? f.value}
                onChange={(e) => (setTyped({ ...typed, [f.id]: e.target.value }), setSaid(null))}
                className="input min-w-0 flex-1"
              />
            </label>
          </li>
        ))}
      </ul>
      {families.length === 0 && <p>Nobody is on the guest list yet.</p>}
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
