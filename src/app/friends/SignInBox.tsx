"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { readCode } from "@/lib/friends";
import { GoogleMark } from "../ui/kit";
import { checkCode, googleTo, sendCode, type SignInFrom } from "./actions";
import { box, field, fieldLabel, H1, outline, primary, Problem, quiet, small } from "./kit";

// Where the code went, kept for this tab only: people leave to read the email,
// and a phone may reload the page when they come back.
const KEPT = "pangat-code";
const KEEP_MS = 3_600_000;
function keep(next: string, email: string | null) {
  try {
    if (email) sessionStorage.setItem(KEPT, JSON.stringify({ next, email, at: Date.now() }));
    else sessionStorage.removeItem(KEPT);
  } catch {
    // No storage (some private windows): a reload starts again.
  }
}
function kept(next: string): string | null {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as { next?: unknown; email?: unknown; at?: unknown } | null;
    return k?.next === next && typeof k.email === "string" && Date.now() - Number(k.at) < KEEP_MS ? k.email : null;
  } catch {
    return null;
  }
}

/** Sign in with Google or a code by email. `from`: a family's or a group's link, so a new login can be made. */
export default function SignInBox({ from, next, back, error: first }: { from: SignInFrom; next: string; back?: string; error?: string }) {
  const router = useRouter();
  const group = !!from && "group" in from;
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(first ?? null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();

  // After a reload, back to the code screen; not when Google has just failed.
  useEffect(() => {
    const email = first ? null : kept(next);
    if (email) (setEmail(email), setSent(email));
  }, [first, next]);

  const run = (work: () => Promise<{ ok: true } | { ok: false; error: string }>, done: () => void) => {
    setError(null);
    setNote(null);
    start(async () => {
      const r = await work().catch(() => ({ ok: false as const, error: "That didn’t work. Check your connection and try again." }));
      if (r.ok) done();
      else setError(r.error);
    });
  };
  const send = (address: string, again = false) =>
    run(() => sendCode(from, address), () => (keep(next, address), setSent(address), setCode(""), setNote(again ? "Sent again. Use the newest code." : null)));

  if (sent) {
    return (
      <>
        <button type="button" className={quiet} onClick={() => (keep(next, null), setSent(null), setError(null), setNote(null))}>
          ‹ Back
        </button>
        <h1 className={H1}>Type the code</h1>
        <p>
          {!from && "If you have a Pangat login, "}
          {from ? "We" : "we"} sent a code to <strong className="[overflow-wrap:anywhere]">{sent}</strong>.
        </p>
        <form
          className={`${box} flex flex-col gap-3.5`}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!readCode(code)) return setError("Type the whole code from the email.");
            run(() => checkCode(sent, code), () => (keep(next, null), router.replace(next), router.refresh()));
          }}
        >
          <label>
            <span className={fieldLabel}>Code</span>
            <input
              className={`${field} !text-[1.625rem] text-center font-semibold tracking-[0.3em] tabular-nums`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={20}
              autoFocus
              value={code}
              onChange={(e) => (setCode(e.target.value.replace(/[^\d\s]/g, "")), setError(null))}
            />
          </label>
          {error && <Problem>{error}</Problem>}
          {note && <p role="status">{note}</p>}
          <button type="submit" disabled={busy} className={primary}>
            {busy ? "One moment…" : "Continue"}
          </button>
          <button type="button" disabled={busy} className={`${quiet} !self-center`} onClick={() => send(sent, true)}>
            Send it again
          </button>
        </form>
        <p className={small}>It can take a minute. Look in your spam folder too.</p>
      </>
    );
  }

  return (
    <>
      {back && (
        <a href={back} className={quiet}>
          ‹ Back
        </a>
      )}
      <h1 className={H1}>{group ? "Sign in or sign up" : "Sign in"}</h1>
      <p>
        {!from
          ? "Use the Google account or email you joined with. There’s no password."
          : group
            ? "Use the email address the host knows, if you can. There’s no password."
            : "New here? This makes your login too. There’s no password."}
      </p>
      <section className={`${box} flex flex-col gap-3.5`}>
        <form action={googleTo.bind(null, next)}>
          <button type="submit" className={outline}>
            <GoogleMark />
            Continue with Google
          </button>
        </form>
        <p className="text-center text-ink-soft">or get a code by email</p>
        <form
          className="flex flex-col gap-3.5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const address = email.trim();
            if (!/^[^ @]+@[^ @]+\.[^ @]+$/.test(address)) return setError("Check the email address.");
            send(address);
          }}
        >
          <label>
            <span className={fieldLabel}>Your email</span>
            <input className={field} type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => (setEmail(e.target.value), setError(null))} />
          </label>
          {error && <Problem>{error}</Problem>}
          <button type="submit" disabled={busy} className={primary}>
            {busy ? "Sending…" : "Send me a code"}
          </button>
        </form>
      </section>
    </>
  );
}
