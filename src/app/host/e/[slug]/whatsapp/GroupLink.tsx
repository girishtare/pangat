"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { Guess } from "@/lib/group";
import { WhatsAppIcon } from "../../../../ui/kit";
import Modal, { ModalBody, ModalFooter } from "../../../../ui/Modal";
import { closeLinkAction, confirmAction, newLinkAction, removeJoinedAction, turnDownAction, type Answer } from "./groupActions";

export interface GroupLinkProps {
  slug: string;
  /** off: guests can't sign in (Event settings); over: the event has been. */
  state: "open" | "closed" | "over" | "off";
  url: string;
  event: string;
  line: string;
  /** WhatsApp, with the message written. */
  send: string;
  families: { id: string; name: string }[];
  /** Families with an email. */
  saved: number;
  waiting: { id: string; name: string; email: string; heads: number | null; guess: Guess }[];
  joined: { id: string; family: string; name: string; email: string }[];
}

const card = "card min-w-0 p-[18px] sm:p-[22px]";
const H = "font-display text-[1.25rem] text-ink";
const codeOf = (url: string) => url.slice(url.lastIndexOf("/") + 1);
const plain = "btn btn-quiet min-h-11 px-2";

/** One link for the group, who signed in from it, and who has joined. The owner's. Design: 31 Dec. */
export default function GroupLink(p: GroupLinkProps) {
  const { slug, families, waiting, joined } = p;
  const [said, setSaid] = useState<{ at: "link" | "check" | "joined"; ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<"new" | "close" | { id: string; name: string; family: string } | null>(null);
  // A replaced link shows at once: the page's own copy comes a moment later,
  // and until then Copy and Send would still hand out the dead one.
  const [fresh, setFresh] = useState<{ was: string; code: string } | null>(null);
  const now = (s: string) => (fresh && p.url === fresh.was ? s.replaceAll(codeOf(p.url), fresh.code) : s);
  const [url, sendUrl] = [now(p.url), now(p.send)];
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();

  const run = (at: "link" | "check" | "joined", work: () => Promise<Answer>) => {
    setSaid(null);
    start(async () => {
      const r = await work().catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
      setAsk(null);
      if (r.ok && r.code) setFresh({ was: p.url, code: r.code });
      const text = r.ok ? r.message : r.error;
      if (text) setSaid({ at, ok: r.ok, text });
    });
  };
  const status = (at: "link" | "check" | "joined") =>
    said?.at === at && (
      <p role={said.ok ? "status" : "alert"} className={`alert font-semibold ${said.ok ? "alert-success" : "alert-error"}`}>
        {said.text}
      </p>
    );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setSaid({ at: "link", ok: true, text: "Link copied." });
    } catch {
      setSaid({ at: "link", ok: false, text: "Your browser didn’t allow copying. Press and hold the link to copy it." });
    }
  };

  const picked = (w: GroupLinkProps["waiting"][number]) => {
    const v = picks[w.id] ?? w.guess.id ?? "";
    return v === "new" || families.some((f) => f.id === v) ? v : "";
  };
  // Two people both guessed as one family aren't both "likely".
  const likely = waiting.filter((w) => w.guess.sure && picks[w.id] === undefined && waiting.filter((x) => picked(x) === w.guess.id).length === 1);
  const missing = families.length - p.saved;

  return (
    <div className="mb-8 grid items-start gap-4 lg:grid-cols-2">
      <section className={`${card} space-y-3.5`} aria-labelledby="group-title">
        <h2 id="group-title" className={H}>
          One link for the group
        </h2>
        {p.state === "off" && (
          <p>
            Guests can’t sign in to this event, so the link doesn’t work.{" "}
            <Link href={`/host/e/${slug}/settings#friends`} className="font-semibold text-kumkum underline underline-offset-2">
              Change it in Event settings
            </Link>
          </p>
        )}
        {p.state === "over" && <p>The event is over, so the link is closed. People who are in still see it.</p>}
        {p.state === "closed" && (
          <>
            <p>The link is closed. People who are in still see the event, and their own links still work.</p>
            {status("link")}
            <button type="button" disabled={busy} className="btn btn-primary" onClick={() => run("link", () => newLinkAction(slug).then((r) => (r.ok ? { ok: true, message: "New link ready." } : r)))}>
              Make a new link
            </button>
          </>
        )}
        {p.state === "open" && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-haldi-soft px-3.5 py-3">
              <span className="min-w-0 flex-[1_1_12.5rem]">
                <strong>
                  Emails saved for {p.saved} of {families.length} {families.length === 1 ? "family" : "families"}
                </strong>
                <span className="block text-sm text-ink-soft">Anyone whose email is saved goes straight in. The rest come to you to check.</span>
              </span>
              {families.length > 0 && (
                <Link href={`/host/e/${slug}/whatsapp/emails`} className="btn btn-secondary btn-sm">
                  {missing ? `Add the missing ${missing}` : "Guests’ details"}
                </Link>
              )}
            </div>
            <div className="wrap-names rounded-[14px] bg-leaf-soft px-3.5 py-3">
              <strong>{p.event}</strong>
              <br />
              {p.line}
              <br />
              Sign in to see it and reply:
              <br />
              <span className="text-leaf underline [overflow-wrap:anywhere]">{url}</span>
            </div>
            {status("link")}
            <div className="flex flex-wrap gap-2">
              <a href={sendUrl} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp">
                <WhatsAppIcon className="h-5 w-5" />
                Send on WhatsApp
              </a>
              <button type="button" className="btn btn-secondary" onClick={copy}>
                Copy link
              </button>
            </div>
            <p className="text-sm text-ink-soft">It closes by itself when the event is over. Close it sooner if it gets forwarded.</p>
            <div className="flex flex-wrap gap-x-3 border-t border-line pt-2">
              <button type="button" className={plain} onClick={() => setAsk("new")}>
                Replace the link
              </button>
              <button type="button" className={`${plain} text-danger!`} onClick={() => setAsk("close")}>
                Close the link
              </button>
            </div>
          </>
        )}
      </section>

      <div className="min-w-0 space-y-4">
        <section id="check" className={`${card} scroll-mt-20 space-y-2.5`} aria-labelledby="check-title">
          <h2 id="check-title" className={H}>
            Check who this is{waiting.length > 0 && ` (${waiting.length})`}
          </h2>
          {status("check")}
          {waiting.length === 0 ? (
            <p className="text-sm text-ink-soft">Nobody is waiting.</p>
          ) : (
            <>
              <p className="text-sm text-ink-soft">
                They signed in from the group link with an email you haven’t saved. Confirming lets them in and saves the email to the guest and to your Contacts.
              </p>
              {likely.length > 1 && (
                <button type="button" disabled={busy} className="btn btn-primary" onClick={() => run("check", () => confirmAction(slug, likely.map((w) => ({ id: w.id, to: w.guess.id! }))))}>
                  Confirm the {likely.length} likely ones
                </button>
              )}
              <ul>
                {waiting.map((w) => {
                  const to = picked(w);
                  const tone = picks[w.id] !== undefined ? "text-ink-soft" : w.guess.sure ? "text-kumkum" : w.guess.id ? "text-ink-soft" : "text-haldi-deep";
                  return (
                    <li key={w.id} className="space-y-2 border-t border-line py-3.5 last:pb-0">
                      <div className="flex justify-between gap-3">
                        <span className="min-w-0">
                          <strong className="wrap-names">{w.name}</strong>
                          <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">{w.email}</span>
                        </span>
                        <span className="shrink-0 text-sm">{w.heads === null ? "Hasn’t replied" : w.heads ? `Says ${w.heads} coming` : "Says they can’t come"}</span>
                      </div>
                      <p className={`wrap-names text-sm font-semibold ${tone}`}>{w.guess.why}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <select aria-label={`Who is ${w.name}?`} value={to} onChange={(e) => setPicks({ ...picks, [w.id]: e.target.value })} className="input w-auto! min-w-0 flex-[1_1_10.5rem]">
                          <option value="">Who is this?</option>
                          {families.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                          <option value="new">Add as a new guest</option>
                        </select>
                        <button type="button" disabled={busy || !to} className="btn btn-secondary btn-sm" onClick={() => run("check", () => confirmAction(slug, [{ id: w.id, to }]))}>
                          {to === "new" ? "Add and let in" : to ? "Confirm" : "Choose first"}
                        </button>
                        <button type="button" disabled={busy} className={plain} aria-label={`${w.name} is not invited`} onClick={() => run("check", () => turnDownAction(slug, w.id))}>
                          Not invited
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        {(joined.length > 0 || said?.at === "joined") && (
          <section className={`${card} space-y-2.5`} aria-labelledby="joined-title">
            <h2 id="joined-title" className={H}>
              Joined
            </h2>
            {status("joined")}
            <ul className="divide-y divide-line">
              {joined.map((j) => (
                <li key={j.id} className="flex items-center gap-2.5 py-2.5 last:pb-0">
                  <span className="min-w-0 flex-1">
                    <strong className="wrap-names">{j.family}</strong>
                    <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">{j.name === j.family ? j.email : `${j.name}, ${j.email}`}</span>
                  </span>
                  <button type="button" className={`${plain} text-danger!`} aria-label={`Remove ${j.name}`} onClick={() => setAsk({ id: j.id, name: j.name, family: j.family })}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {ask && (
        <Modal title={ask === "new" ? "Replace the link?" : ask === "close" ? "Close the link?" : `Remove ${ask.name}?`} onClose={() => setAsk(null)} width="max-w-md">
          <ModalBody>
            <p>
              {ask === "new"
                ? "The link in the group stops working. People who are in stay in, and personal links still work."
                : ask === "close"
                  ? "Nobody new can join from it. People who are in stay in, and personal links still work."
                  : `They can’t see this event any more, and their email is removed from ${ask.family}. What ${ask.family} replied, paid and owes stays as it is.`}
            </p>
          </ModalBody>
          <ModalFooter>
            <button type="button" className="btn btn-secondary sm:ml-auto" onClick={() => setAsk(null)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              className={`btn ${ask === "new" ? "btn-primary" : "btn-danger"}`}
              onClick={() => (ask === "new" ? run("link", () => newLinkAction(slug)) : ask === "close" ? run("link", () => closeLinkAction(slug)) : run("joined", () => removeJoinedAction(slug, ask.id)))}
            >
              {ask === "new" ? "Replace it" : ask === "close" ? "Close it" : "Remove"}
            </button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}
