"use client";

import { useState } from "react";
import { formatRupees as rs, rupeesInput } from "@/lib/expenses";
import { entries } from "@/lib/inviteFor";
import { askMessage, askOf, wholeRupees, type AskMode } from "@/lib/sharedExpenses";
import Modal, { ModalBody, ModalFooter } from "../../../../../ui/Modal";
import { saveAskAction } from "../sharedActions";
import { Choices, many, Rows, tick, useRun, type Page } from "./bits";

const MODES = [
  ["person", "Per person"],
  ["family", "Per family"],
  ["own", "Different amounts"],
] as const;

const MODES_ONE = [
  ["person", "Per guest"],
  ["own", "Different amounts"],
] as const;

/** Ask for an advance, or change the one asked for. Saving sends nothing. */
export default function AskDialog({ slug, eventName, book, onClose, onDone }: Page & { onClose: () => void; onDone: (m: string) => void }) {
  const host = book.people.find((p) => p.host)!;
  const others = book.people.filter((p) => p.sharing && !p.host);
  const ask = book.ask;
  const one = !!book.one;
  const [mode, setMode] = useState<AskMode>(one && ask?.mode !== "own" ? "person" : (ask?.mode ?? "person"));
  const [rate, setRate] = useState(rupeesInput(ask?.rate ?? null));
  const [by, setBy] = useState(ask?.by ?? "");
  const [why, setWhy] = useState(ask?.why ?? "");
  const [upi, setUpi] = useState(ask?.upi ?? "");
  const [ids, setIds] = useState(() => others.filter((p) => !ask || p.asked).map((p) => p.id));
  const [own, setOwn] = useState<Record<string, string>>(() => Object.fromEntries(others.map((p) => [p.id, rupeesInput(p.askOwn)])));
  const { error, busy, run } = useRun();

  const amountOf = (p: (typeof others)[number]) =>
    askOf({ mode, rate: wholeRupees(rate), by: null, why: null, upi: null }, { size: p.size, asked: ids.includes(p.id), askOwn: wholeRupees(own[p.id]) });
  const asked = others.filter((p) => amountOf(p) > 0);
  const shared = book.expenses.reduce((n, e) => n + (e.split === "none" ? 0 : e.amount), 0);
  const heads = book.people.reduce((n, p) => n + (p.sharing ? p.size : 0), 0);
  const first = asked[0] ?? others[0];

  return (
    <Modal title={ask ? "Change the advance" : "Ask for an advance"} onClose={onClose}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => saveAskAction(slug, { mode, rate, by, why, upi, people: ids.map((id) => ({ id, amount: own[id] ?? "" })) }),
            () => onDone(`Saved. Nothing has been sent yet: tap Ask beside each ${one ? "guest" : "family"}.`),
          );
        }}
      >
        <ModalBody>
          <Choices legend="How much?" name="advmode" options={one ? MODES_ONE : MODES} value={mode} onPick={setMode} />
          <div className="grid gap-3 sm:grid-cols-2">
            {mode !== "own" && (
              <label>
                <span className="label">{mode === "family" ? "Amount per family (₹)" : one ? "Amount per guest (₹)" : "Amount per person (₹)"}</span>
                <input className="input" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0" />
              </label>
            )}
            <label>
              <span className="label">Needed by</span>
              <input className="input" type="date" value={by} onChange={(e) => setBy(e.target.value)} />
            </label>
          </div>
          {shared > 0 && (
            <p className="-mt-1 text-sm text-ink-soft">
              Costs entered so far come to {rs(shared)}, about {rs(Math.round(shared / heads / 100) * 100)} a person.
            </p>
          )}
          <Rows label="Who to ask">
            {others.map((p) => {
              const on = ids.includes(p.id);
              return (
                <div key={p.id} className="flex min-h-13 items-center gap-3 px-3 py-1">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" className={tick} checked={on} onChange={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])} />
                    <span className="wrap-names min-w-0 font-semibold">{p.name}</span>
                    {!one && <span className="whitespace-nowrap text-[0.8125rem] text-ink-soft">{many(p.size, "person", "people")}</span>}
                  </label>
                  {mode === "own" && on ? (
                    <input
                      className="input w-28 shrink-0 text-right"
                      inputMode="numeric"
                      aria-label={`Advance from ${p.name}`}
                      placeholder="₹0"
                      value={own[p.id] ?? ""}
                      onChange={(e) => setOwn({ ...own, [p.id]: e.target.value })}
                    />
                  ) : (
                    <span className={`whitespace-nowrap tabular-nums ${on ? "font-semibold" : "text-sm text-ink-soft"}`}>{on ? rs(amountOf(p)) : "Not asked"}</span>
                  )}
                </div>
              );
            })}
          </Rows>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">
                What’s it for? <span className="font-normal text-ink-soft">(optional)</span>
              </span>
              <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={80} placeholder="to book the venue" />
            </label>
            <label>
              <span className="label">
                Your UPI ID <span className="font-normal text-ink-soft">(optional)</span>
              </span>
              <input className="input" value={upi} onChange={(e) => setUpi(e.target.value)} maxLength={100} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            </label>
          </div>
          {first && (
            <div className="rounded-[14px] bg-leaf-soft px-4 py-3">
              <p className="text-sm font-semibold">The WhatsApp message</p>
              <p className="wrap-names mt-1">{askMessage({ name: first.name, amount: amountOf(first), host: host.name, event: eventName, ask: { by: by || null, why, upi: upi.trim() || null } })}</p>
            </div>
          )}
          <p className="text-sm text-ink-soft">You aren’t in the list: the bills you pay count as your part.</p>
        </ModalBody>
        <ModalFooter error={error}>
          <p role="status" className="font-semibold tabular-nums max-sm:basis-full sm:flex-1">
            {rs(asked.reduce((n, p) => n + amountOf(p), 0))} from {entries(asked.length, one)}
          </p>
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "Saving…" : "Save"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
