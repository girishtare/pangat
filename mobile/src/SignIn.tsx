import { useEffect, useRef, useState, type FormEvent } from "react";
import { readCode } from "@lib/friends";
import app from "../app.config.json";
import { sendCode, signIn } from "./api";
import { onGoogleBack, startGoogle } from "./google";
import icon from "./icon.png";
import { usePhoneBack } from "./phoneBack";
import { Head } from "./ui";

export default function SignIn({ why, done }: { why: string | null; done: () => void }) {
  const [step, setStep] = useState<"hello" | "email" | "code">("hello");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const back = () => (setError(null), setSay(null), setStep(step === "code" ? "email" : "hello"));
  usePhoneBack(back, step !== "hello");

  const finished = useRef(done);
  finished.current = done;
  useEffect(
    () =>
      onGoogleBack(
        () => (setStep("hello"), setError(null), setBusy(true)),
        (problem) => (setStep("hello"), setBusy(false), problem ? setError(problem) : finished.current()),
      ),
    [],
  );

  const run = async (work: () => Promise<string | null>, ok: () => void) => {
    setBusy(true);
    setError(null);
    setSay(null);
    const problem = await work();
    setBusy(false);
    if (problem) setError(problem);
    else ok();
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    run(() => sendCode(email), () => (setCode(""), setStep("code")));
  };
  const check = (e: FormEvent) => {
    e.preventDefault();
    if (!readCode(code)) return setError("Type the whole code from the email.");
    run(() => signIn(email, code), done);
  };
  const problem = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  if (step === "hello") {
    return (
      <div className="page">
        <main className="welcome">
          <img src={icon} className="mark" alt="" />
          <p>{app.name}</p>
          <h1>Know who’s coming, and who paid for what</h1>
          <p className="soft">For hosts, and for friends who share the plans and the costs.</p>
          {why && <p className="note" role="status">{why}</p>}
          <span className="push" />
          {problem}
          <button type="button" className="btn wide google" disabled={busy} onClick={() => (setError(null), startGoogle().then(setError))}>
            <GoogleMark />
            {busy ? "Signing you in" : "Continue with Google"}
          </button>
          <button type="button" className="btn wide line" disabled={busy} onClick={() => (setError(null), setStep("email"))}>
            Continue with email
          </button>
          <p className="small soft" style={{ textAlign: "center" }}>
            Only replying to an invitation? Open the link you were sent. You don’t need this app.
          </p>
        </main>
      </div>
    );
  }
  if (step === "email") {
    return (
      <div className="page">
        <Head title="Your email" back={back} />
        <main>
          <form onSubmit={send} className="sect" style={{ gap: 16 }} noValidate>
            <p>Use the email your events are under. We’ll send you a code; there’s no password.</p>
            <label>
              <span className="label">Email</span>
              <input className="field" type="email" name="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </label>
            {problem}
            <button className="btn wide" disabled={busy || !email.trim()}>
              {busy ? "Sending" : "Send me a code"}
            </button>
          </form>
        </main>
      </div>
    );
  }
  return (
    <div className="page">
      <Head title="Check your email" back={back} />
      <main>
        <form onSubmit={check} className="sect" style={{ gap: 16 }} noValidate>
          <p>
            If <b>{email.trim()}</b> is in {app.name}, a code is on its way. It can take a minute.
          </p>
          <label>
            <span className="label">Code</span>
            <input className="field code" inputMode="numeric" autoComplete="one-time-code" name="code" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </label>
          {problem}
          {say && <p role="status">{say}</p>}
          <button className="btn wide" disabled={busy}>
            {busy ? "Checking" : "Sign in"}
          </button>
          <div className="chips">
            <button type="button" className="btn text" disabled={busy} onClick={() => run(() => sendCode(email), () => (setCode(""), setSay("A new code is on its way. The old one no longer works.")))}>
              Send it again
            </button>
            <button type="button" className="btn text" disabled={busy} onClick={back}>
              Use another email
            </button>
          </div>
          <p className="small soft">No email? Check spam, and that it’s the address the host has for you. New here? Open the link you were sent first.</p>
        </form>
      </main>
    </div>
  );
}

/** Google's own mark and colours, as its sign-in rules ask. */
const GoogleMark = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);
