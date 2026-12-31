"use client";

import { useState } from "react";
import { formatRupees as rs } from "@/lib/expenses";
import { balances, dropOut, paidOf, sharesOf, type OutPick, type Person } from "@/lib/sharedExpenses";
import Modal, { ModalBody, ModalFooter } from "../../../../../ui/Modal";
import { dropOutAction } from "../sharedActions";
import { Rows, tick, useRun, type Page } from "./bits";

/** Someone can't come after money was involved. The host decides each time; nothing is picked for them (owner, 31 Dec). */
export default function OutDialog({ slug, book, person, onClose, onDone }: Page & { person: Person; onClose: () => void; onDone: (m: string) => void }) {
  const put = balances(book).get(person.id)!.put;
  const mine = sharesOf(book, person.id);
  const [pick, setPick] = useState<OutPick | null>(null);
  // To start with, the bills with money paid on them.
  const [still, setStill] = useState(() => mine.filter((m) => paidOf(m.expense) > 0).map((m) => m.expense.id));
  const { error, setError, busy, run } = useRun();

  const ways: [OutPick, string, string][] = [
    ["back", put > 0 ? "Give it all back" : "They pay nothing", "Everyone else covers their share."],
    ...(put > 0 ? ([["keep", "Keep it towards the costs", "It comes off what everyone else has to cover."]] as [OutPick, string, string][]) : []),
    ["some", "They still pay for some bills", "You tick which ones, such as a venue already booked."],
  ];
  const share = pick ? dropOut(book, person.id, pick, still, put).share : 0;
  const all = mine.reduce((n, m) => n + m.share, 0);

  return (
    <Modal title={`${person.name} can’t come`} onClose={onClose}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pick) return setError("Choose one first.");
          run(() => dropOutAction(slug, person.id, pick, still), () => onDone(`${person.name} is out. Everyone’s share is worked out again.`));
        }}
      >
        <ModalBody>
          <p>{put > 0 ? `${person.name} has put in ${rs(put)}. You decide what happens to it.` : `${person.name} hasn’t put any money in.`}</p>
          <div role="radiogroup" aria-label="What happens to their money" className="flex flex-col gap-2">
            {ways.map(([key, name, sub]) => (
              <label key={key} className="choice choice-check !justify-start !rounded-[14px] text-left">
                <input type="radio" name="outway" checked={pick === key} onChange={() => (setPick(key), setError(null))} />
                <span>
                  {name}
                  <span className="block text-sm font-normal text-ink-soft">{sub}</span>
                </span>
              </label>
            ))}
          </div>
          {pick === "some" &&
            (mine.length ? (
              <Rows label="What they still pay for">
                {mine.map(({ expense: e, share: s }) => (
                  <label key={e.id} className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-1.5">
                    <input type="checkbox" className={tick} checked={still.includes(e.id)} onChange={() => setStill(still.includes(e.id) ? still.filter((x) => x !== e.id) : [...still, e.id])} />
                    <span className="min-w-0 flex-1">
                      <span className="wrap-names block font-semibold">{e.title}</span>
                      <span className="hint block">{paidOf(e) >= e.amount ? "Paid" : paidOf(e) ? "Part paid" : "Nothing paid yet"}</span>
                    </span>
                    <span className="whitespace-nowrap font-semibold tabular-nums">{rs(s)}</span>
                  </label>
                ))}
              </Rows>
            ) : (
              <p className="text-ink-soft">{person.name} isn’t in any expense yet.</p>
            ))}
          {pick && (
            <div role="status" className="rounded-[14px] bg-kumkum-soft px-4 py-3">
              <p className="font-semibold">
                {put > share ? `You give ${person.name} back ${rs(put - share)}` : put < share ? `${person.name} still owes ${rs(share - put)}` : "Nothing to give back or collect"}
              </p>
              <p>{all > share ? `Everyone else covers ${rs(all - share)} between them.` : all < share ? `Everyone else pays ${rs(share - all)} less between them.` : "Nobody else’s share changes."}</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter error={error}>
          <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "Saving…" : "Take them out"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
