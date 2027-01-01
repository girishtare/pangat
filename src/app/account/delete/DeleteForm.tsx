"use client";

import { useState, useTransition } from "react";
import type { AccountPlan, OwnedEvent } from "@/lib/store/account";
import { box, danger, field, fieldLabel, H2, Problem, small } from "../../friends/kit";
import { deleteMyAccount } from "./actions";

const some = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);

/** What goes with a deleted event, in words. */
function goes(e: OwnedEvent): string {
  const wedding = e.kind === "wedding";
  const parts = [
    e.families ? some(e.families, wedding ? "household" : "family", wedding ? "households" : "families") : "",
    e.replied ? `${e.replied.toLocaleString("en-IN")} of their replies` : "",
    e.expenses ? some(e.expenses, "expense", "expenses") : "",
  ].filter(Boolean);
  return `Deleted for everyone${parts.length ? `, with ${and(parts)}` : ""}.${e.families ? " Guests’ links stop working." : ""}`;
}

export default function DeleteForm({ plan, email }: { plan: AccountPlan; email: string }) {
  const [to, setTo] = useState<Record<string, string | null>>(() => Object.fromEntries(plan.owned.map((e) => [e.id, e.heirs[0]?.id ?? null])));
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const ends = plan.owned.filter((e) => to[e.id] === null).length;

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (word.trim().toUpperCase() !== "DELETE") return setError("Type DELETE to confirm.");
        setError(null);
        start(async () => {
          const r = await deleteMyAccount(word, to).catch(() => ({ error: "That didn’t work. Check your connection, reload this page and try again." }));
          if (r) setError(r.error);
        });
      }}
    >
      {plan.owned.length > 0 && (
        <section className={box}>
          <h2 className={H2}>Events you host</h2>
          <ul className="divide-y divide-line">
            {plan.owned.map((e) => {
              const heir = e.heirs.find((h) => h.id === to[e.id]);
              return (
                <li key={e.id} className="space-y-2 py-3.5 last:pb-0">
                  <strong className="wrap-names block">{e.name}</strong>
                  {e.heirs.length > 0 && (
                    <select aria-label={`What happens to ${e.name}`} className={field} value={to[e.id] ?? ""} disabled={busy} onChange={(x) => setTo({ ...to, [e.id]: x.target.value || null })}>
                      {e.heirs.map((h) => (
                        <option key={h.id} value={h.id}>
                          Pass it to {h.name}
                        </option>
                      ))}
                      <option value="">Delete the event</option>
                    </select>
                  )}
                  {heir ? (
                    <p className="wrap-names">
                      {heir.name} becomes the owner and sees everything, also the costs. Guests’ links keep working.
                      {e.expenses > 0 && e.kind !== "wedding" && " Your name stays on what you paid, hold and owe."}
                    </p>
                  ) : (
                    <p className="font-semibold text-danger">{goes(e)}</p>
                  )}
                  {e.notYet.length > 0 && !heir && <p className={small}>{and(e.notYet)} can’t take it over: they haven’t accepted the invitation yet.</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={box}>
        <h2 className={H2}>{plan.owned.length ? "Also deleted" : "What is deleted"}</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li className="[overflow-wrap:anywhere]">
            Your login, and {email} wherever a host has saved it.
          </li>
          {plan.contacts > 0 && <li>Your {some(plan.contacts, "contact", "contacts")}, and your groups.</li>}
          {plan.helping.length > 0 && <li className="wrap-names">Your place as co-owner of {and(plan.helping)}. Your tasks go to the owner.</li>}
        </ul>
      </section>

      {plan.invited.length > 0 && (
        <section className={box}>
          <h2 className={H2}>What stays</h2>
          <p className="mt-2">Your family’s reply and its part in the shared costs, because the other families’ sums depend on them:</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            {plan.invited.map((i, n) => (
              <li key={n} className="wrap-names">
                {i.event} ({i.family})
              </li>
            ))}
          </ul>
          <p className={`mt-2 ${small}`}>If you owe or are owed money there, settle it first. Afterwards only the host can record it.</p>
        </section>
      )}

      <section className={`${box} flex flex-col gap-3.5 !border-danger`}>
        <p className="font-semibold text-danger">
          This can’t be undone. {ends > 0 && `${some(ends, "event is", "events are")} deleted with your account.`}
        </p>
        <label>
          <span className={fieldLabel}>Type DELETE to confirm</span>
          <input className={field} value={word} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={20} disabled={busy} onChange={(e) => (setWord(e.target.value), setError(null))} />
        </label>
        {error && <Problem>{error}</Problem>}
        <button type="submit" disabled={busy || word.trim().toUpperCase() !== "DELETE"} className={danger}>
          {busy ? "Deleting…" : "Delete my account"}
        </button>
      </section>
    </form>
  );
}
