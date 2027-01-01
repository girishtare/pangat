import { useState, type FormEvent } from "react";
import { readCode } from "@lib/friends";
import app from "../app.config.json";
import { sendCode, signIn } from "./api";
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
          <button type="button" className="btn wide" onClick={() => setStep("email")}>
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
