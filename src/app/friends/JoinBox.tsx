"use client";

import { useState, useTransition } from "react";
import { MAX_NAME } from "@/lib/friends";
import { joinAs } from "./actions";
import { box, field, fieldLabel, primary, Problem } from "./kit";

export default function JoinBox({ token, name: first, children }: { token: string; name: string; children: React.ReactNode }) {
  const [name, setName] = useState(first);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <section className={`${box} flex flex-col gap-3.5`}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          start(async () => {
            const r = await joinAs(token, name);
            if (r && !r.ok) setError(r.error);
          });
        }}
      >
        <label>
          <span className={fieldLabel}>Your name</span>
          <input className={field} autoComplete="name" maxLength={MAX_NAME} value={name} onChange={(e) => (setName(e.target.value), setError(null))} />
        </label>
        {error && <Problem>{error}</Problem>}
        <button type="submit" disabled={busy} className={primary}>
          {busy ? "Joining…" : "Join"}
        </button>
      </form>
      {children}
    </section>
  );
}
