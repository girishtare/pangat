"use client";

import { useState, useTransition } from "react";
import { answerAsk } from "../../friends/actions";
import { outline, primary, Problem } from "../../friends/kit";

/** People asking to join this family; anyone already in can answer. */
export default function FamilyAsks({ slug, asking }: { slug: string; asking: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const answer = (id: string, yes: boolean) => {
    setError(null);
    start(async () => {
      const r = await answerAsk(slug, id, yes).catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
      if (!r.ok) setError(r.error);
    });
  };
  return (
    <>
      {asking.map((a) => (
        <div key={a.id} className="flex flex-col gap-2.5 rounded-[14px] bg-haldi-soft p-3.5">
          <p className="wrap-names">
            <strong className="font-semibold">{a.name}</strong> wants to join your family
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={primary} aria-label={`Let ${a.name} in`} onClick={() => answer(a.id, true)}>
              Let in
            </button>
            <button type="button" disabled={busy} className={outline} aria-label={`Say no to ${a.name}`} onClick={() => answer(a.id, false)}>
              No
            </button>
          </div>
        </div>
      ))}
      {error && <Problem>{error}</Problem>}
    </>
  );
}
