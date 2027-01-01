"use client";

import { useState, useTransition } from "react";
import { MAX_NAME } from "@/lib/friends";
import { MAX_HEADS } from "@/lib/validate";
import type { Answer } from "./actions";
import { cantCome, replyWaiting, tellHost } from "./groupActions";
import { box, field, fieldLabel, H2, outline, primary, Problem, quiet } from "./kit";

function useAnswer() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (work: () => Promise<Answer>, done?: () => void) => {
    setError(null);
    start(async () => {
      const r = await work().catch(() => ({ ok: false as const, error: "That didn’t work. Check your connection and try again." }));
      // Nothing comes back when it goes on to another page.
      if (r && !r.ok) setError(r.error);
      else done?.();
    });
  };
  return { error, setError, busy, run };
}

export function NameBox({ code }: { code: string }) {
  const [name, setName] = useState("");
  const { error, setError, busy, run } = useAnswer();
  return (
    <form
      className={`${box} flex flex-col gap-3.5`}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => tellHost(code, name));
      }}
    >
      <label>
        <span className={fieldLabel}>Your full name</span>
        <input className={field} autoComplete="name" maxLength={MAX_NAME} value={name} onChange={(e) => (setName(e.target.value), setError(null))} />
      </label>
      {error && <Problem>{error}</Problem>}
      <button type="submit" disabled={busy} className={primary}>
        {busy ? "One moment…" : "Continue"}
      </button>
    </form>
  );
}

const step = "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-line bg-card text-xl font-semibold text-kumkum disabled:opacity-40";

function HowMany({ n, set }: { n: number; set: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <strong className="font-semibold">How many of you?</strong>
      <span className="inline-flex shrink-0 items-center gap-1">
        <button type="button" aria-label="One less" disabled={n <= 1} onClick={() => set(n - 1)} className={step}>
          −
        </button>
        <span aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">
          {n}
        </span>
        <button type="button" aria-label="One more" disabled={n >= MAX_HEADS} onClick={() => set(n + 1)} className={step}>
          +
        </button>
      </span>
    </div>
  );
}

/** While the host hasn't said who they are: kept, and counted once they are in. */
export function WaitingReply({ code, heads, one }: { code: string; heads: number | null; /** Each invitation is for one person: yes or no. */ one: boolean }) {
  const [n, setN] = useState(one ? 1 : heads || 2);
  const [changing, setChanging] = useState(false);
  const { error, busy, run } = useAnswer();
  if (heads !== null && !changing) {
    return (
      <section className="flex flex-col gap-3 rounded-[1.25rem] bg-kumkum-soft px-4 py-[18px]">
        <h2 className={H2}>{heads && one ? "You’re coming" : heads ? `${heads} ${heads === 1 ? "person" : "people"}, coming` : "You can’t come"}</h2>
        <p>Saved. It counts once the host lets you in.</p>
        <button type="button" className={`${quiet} !self-center`} onClick={() => setChanging(true)}>
          Change it
        </button>
      </section>
    );
  }
  const say = (v: number) => run(() => replyWaiting(code, v), () => setChanging(false));
  return (
    <section className={`${box} flex flex-col gap-3.5`}>
      <h2 className={H2}>Reply while you wait</h2>
      {!one && <HowMany n={n} set={setN} />}
      {error && <Problem>{error}</Problem>}
      <button type="button" disabled={busy} className={primary} onClick={() => say(n)}>
        {one ? "Yes, I’m coming" : "Yes, we’re coming"}
      </button>
      <button type="button" disabled={busy} className={outline} onClick={() => say(0)}>
        {one ? "No, I can’t" : "No, we can’t"}
      </button>
    </section>
  );
}

/** Just let in by their email: how many here, then days and food on the family's own reply page. */
export function FirstReply({ slug, token, start, one }: { slug: string; token: string; start: number; one: boolean }) {
  const [n, setN] = useState(start);
  const { error, busy, run } = useAnswer();
  return (
    <section className={`${box} flex flex-col gap-3.5`}>
      {!one && <HowMany n={n} set={setN} />}
      {error && <Problem>{error}</Problem>}
      <a href={`/r/${token}?n=${n}`} className={primary}>
        {one ? "Yes, I’m coming" : "Yes, we’re coming"}
      </a>
      <button type="button" disabled={busy} className={outline} onClick={() => run(() => cantCome(slug))}>
        {one ? "No, I can’t" : "No, we can’t"}
      </button>
    </section>
  );
}
