"use client";

import { useState } from "react";
import { formatRupees as rs, METHOD_LABEL, rupeesInput } from "@/lib/expenses";
import { advanceFrom, askOf, wholeRupees, type Person } from "@/lib/sharedExpenses";
import Modal, { ModalBody, ModalFooter } from "../../../../../ui/Modal";
import { addAdvanceAction, undoAdvanceAction } from "../sharedActions";
import { useRun, type Page } from "./bits";

/** An advance has come in, all of it or part. */
export default function GotDialog({ slug, book, today, person, onClose, onDone }: Page & { person: Person; onClose: () => void; onDone: (m: string) => void }) {
  const had = advanceFrom(book, person.id);
  const [amount, setAmount] = useState(rupeesInput(Math.max(0, askOf(book.ask!, person) - had)));
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState("upi");
  const { error, busy, run } = useRun();
  return (
    <Modal title={`Advance from ${person.name}`} onClose={onClose}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addAdvanceAction(slug, { person: person.id, amount, paidOn, method }), () => onDone(`${rs(wholeRupees(amount) ?? 0)} from ${person.name} is in.`));
        }}
      >
        <ModalBody>
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className="label">Amount that came in (₹)</span>
              <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <label>
              <span className="label">Date</span>
              <input className="input" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </label>
            <label>
              <span className="label">How</span>
              <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                {(["upi", "cash", "bank", "cheque"] as const).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {had > 0 ? (
            <p className="text-sm text-ink-soft">
              {rs(had)} has already come in.{" "}
              <button
                type="button"
                disabled={busy}
                className="min-h-11 font-semibold text-kumkum underline underline-offset-[3px]"
                onClick={() => run(() => undoAdvanceAction(slug, person.id), () => onDone(`${person.name}’s advance taken back off.`))}
              >
                Take it back off
              </button>
            </p>
          ) : (
            <p className="text-sm text-ink-soft">If they sent a different amount, change it here.</p>
          )}
        </ModalBody>
        <ModalFooter error={error}>
          <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "Saving…" : "It’s in"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
