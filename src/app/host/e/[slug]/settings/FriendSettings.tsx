"use client";

import { useState, useTransition } from "react";
import type { FriendAccess } from "@/lib/friends";
import { Section, WhatsAppIcon } from "../../../../ui/kit";
import Modal, { ModalBody, ModalFooter } from "../../../../ui/Modal";
import { answerJoinAction, removeFriendAction, saveAccessAction, type Answer } from "./friendActions";

export interface FamilyRow {
  id: string;
  name: string;
  /** WhatsApp, with their link and how to sign in. */
  send: string;
  members: { id: string; name: string; email: string; status: "in" | "asking" }[];
}

const SWITCHES: { key: keyof FriendAccess; name: string; note: string }[] = [
  { key: "signIn", name: "Guests can sign in", note: "They see the event’s details. Replying never needs a sign-in." },
  { key: "list", name: "Who’s coming", note: "Names and replies. Never phone numbers or emails." },
  { key: "costs", name: "Costs", note: "Every expense and who owes whom, once you split the costs." },
  { key: "add", name: "They can add what they paid", note: "They change only their own. You can change or remove any." },
];

/** Event settings for get-togethers and trips: what guests can see, and who has signed in. Design: 31 Dec. */
export default function FriendSettings({ slug, access, families }: { slug: string; access: FriendAccess; families: FamilyRow[] }) {
  const [on, setOn] = useState(access);
  const [say, setSay] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string; family: string } | null>(null);
  const [busy, start] = useTransition();

  const run = (work: () => Promise<Answer>, undo?: () => void, quiet = false) => {
    setSay(null);
    setError(null);
    start(async () => {
      const r = await work().catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
      setRemoving(null);
      if (!r.ok) {
        undo?.();
        setError(r.error);
      } else if (!quiet) setSay(r.message);
    });
  };
  const flip = (key: keyof FriendAccess) => {
    const next = { ...on, [key]: !on[key] };
    setOn(next);
    run(() => saveAccessAction(slug, next), () => setOn(on), true);
  };
  const problem = error && (
    <p role="alert" className="alert alert-error font-semibold">
      {error}
    </p>
  );
  // Families with someone waiting come first.
  const rows = [...families].sort((a, b) => Number(b.members.some((m) => m.status === "asking")) - Number(a.members.some((m) => m.status === "asking")));

  return (
    <>
      <Section className="mt-5" id="friends" title="What guests can see">
        <div className="divide-y divide-line">
          {SWITCHES.filter((s) => s.key === "signIn" || on.signIn).map((s) => {
            const off = s.key === "add" && !on.costs;
            return (
              <label key={s.key} className={`flex gap-3 py-3 first:pt-0 ${off ? "opacity-60" : "cursor-pointer"}`}>
                <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-kumkum" checked={on[s.key] && !off} disabled={off || busy} onChange={() => flip(s.key)} />
                <span>
                  <strong className="font-semibold">{s.name}</strong>
                  <span className="block text-ink-soft">{s.note}</span>
                </span>
              </label>
            );
          })}
        </div>
        {!on.signIn && <p className="mt-2 text-ink-soft">Nobody but you can see the guest list or the costs. Expenses and balances stay.</p>}
        {!on.signIn && problem}
      </Section>

      {on.signIn && (
        <Section className="mt-5" title="Who has signed in" subtitle="The first person to sign in from a family’s link joins at once. Anyone after that waits for a yes from their family or from you. Two people for each family. The one link for a group is on Invitations.">
          <div className="space-y-3">
            {say && (
              <p role="status" className="alert alert-success font-semibold">
                {say}
              </p>
            )}
            {problem}
            {rows.length === 0 && <p>Nobody is on the guest list yet.</p>}
          </div>
          <ul className="divide-y divide-line">
            {rows.map((f) => {
              const inside = f.members.filter((m) => m.status === "in");
              return (
                <li key={f.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <strong className="wrap-names min-w-0 font-semibold">{f.name}</strong>
                    <a href={f.send} target="_blank" rel="noopener noreferrer" className="btn btn-sm border-whatsapp bg-card text-whatsapp hover:bg-leaf-soft" aria-label={`Send ${f.name} their link on WhatsApp`}>
                      <WhatsAppIcon className="h-5 w-5 shrink-0" />
                      {inside.length ? "Send link again" : "Send link on WhatsApp"}
                    </a>
                  </div>
                  {f.members.length === 0 && <p className="text-ink-soft">Nobody yet</p>}
                  {inside.map((m) => (
                    <div key={m.id} className="mt-1 flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="wrap-names">{m.name}</span>
                        <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">{m.email}</span>
                      </span>
                      <button type="button" disabled={busy} className="btn btn-quiet min-h-11 text-danger" aria-label={`Remove ${m.name}`} onClick={() => setRemoving({ id: m.id, name: m.name, family: f.name })}>
                        Remove
                      </button>
                    </div>
                  ))}
                  {f.members
                    .filter((m) => m.status === "asking")
                    .map((m) => (
                      <div key={m.id} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-haldi-soft px-3.5 py-2.5">
                        <span className="min-w-0 flex-1 basis-48">
                          <span className="wrap-names">
                            <strong className="font-semibold">{m.name}</strong> wants to join
                          </span>
                          <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">{m.email}</span>
                        </span>
                        <span className="flex gap-2">
                          <button type="button" disabled={busy} className="btn btn-primary btn-sm" aria-label={`Let ${m.name} in`} onClick={() => run(() => answerJoinAction(slug, m.id, true))}>
                            Let in
                          </button>
                          <button type="button" disabled={busy} className="btn btn-secondary btn-sm" aria-label={`Say no to ${m.name}`} onClick={() => run(() => answerJoinAction(slug, m.id, false))}>
                            No
                          </button>
                        </span>
                      </div>
                    ))}
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {removing && (
        <Modal title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)} width="max-w-md">
          <ModalBody>
            <p>They can’t see this event any more, and their email is removed from {removing.family}. What {removing.family} replied, paid and owes stays as it is.</p>
          </ModalBody>
          <ModalFooter>
            <button type="button" className="btn btn-secondary sm:ml-auto" onClick={() => setRemoving(null)}>
              Cancel
            </button>
            <button type="button" disabled={busy} className="btn btn-danger" onClick={() => run(() => removeFriendAction(slug, removing.id))}>
              Remove
            </button>
          </ModalFooter>
        </Modal>
      )}
    </>
  );
}
