"use client";

import { useRef, useState } from "react";
import { formatRupees as rs, GST_RATES, METHOD_LABEL, METHODS, pctText, pricingLines, readPricing, rupeesInput, type PricingText } from "@/lib/expenses";
import {
  draftShares,
  keptChanges,
  SHARED_CATEGORIES,
  SHARED_CATEGORY_LABEL,
  SHARED_SPLITS,
  SPLIT_HINT,
  SPLIT_NAME,
  wholeRupees,
  type ExpenseDraft,
  type Family,
  type SharedExpense,
  type SharedSplit,
} from "@/lib/sharedExpenses";
import { dayMonth } from "@/lib/when";
import Modal, { ModalBody, ModalFooter } from "../../../../../ui/Modal";
import { BillBox, uploadBill } from "../BillBox";
import { deleteSharedExpenseAction, saveSharedExpenseAction } from "../sharedActions";
import { Choices, useRun, type Page } from "./bits";
import ShareRows, { asTyped, rowsProblem, without, type Changes } from "./ShareRows";

type Payment = ExpenseDraft["payments"][number] & { key: number; /** Follows the amount until it is typed over. */ auto?: boolean };

function startPricing(e?: SharedExpense): PricingText {
  const p = e?.pricing;
  const d = p?.discount;
  const rate = p?.gstBp == null ? "" : pctText(p.gstBp);
  const listed = rate === "" || (GST_RATES as readonly string[]).includes(rate);
  return {
    price: e ? rupeesInput(p?.price ?? e.amount) : "",
    discount: !d ? "" : d.kind === "pct" ? pctText(d.bp) : rupeesInput(d.paise),
    discountKind: d?.kind ?? "amount",
    gst: listed ? rate : "other",
    gstOther: listed ? "" : rate,
    gstMode: p && !p.gstIncluded && p.gstBp !== null ? "extra" : "included",
  };
}

const addedOn = (at: string) => dayMonth(new Date(Date.parse(at) + 330 * 60_000).toISOString().slice(0, 10));
const optional = <span className="font-normal text-ink-soft">(optional)</span>;

/** On a trip: household id to "Fri 2, Sat 4" where a family's days differ (null where they don't). Null on other kinds. */
export type FamilyDays = Record<string, string | null> | null;

/** Add an expense, or edit one with its payments, split and bill. */
export default function ExpenseDialog({
  slug,
  book,
  asksVeg,
  today,
  functions,
  families,
  familyDays,
  expense,
  onClose,
  onDone,
}: Page & { functions: { id: string; name: string }[]; families: Family[]; familyDays: FamilyDays; expense?: SharedExpense; onClose: () => void; onDone: (m: string) => void }) {
  const host = book.people.find((p) => p.host)!;
  const sharing = book.people.filter((p) => p.sharing);
  const key = useRef(0);
  const payment = (p: Omit<Payment, "key">): Payment => ({ key: key.current++, ...p });

  // As it was when opened: if it changes meanwhile, the save is refused.
  const [version] = useState(expense?.version ?? 0);
  const [title, setTitle] = useState(expense?.title ?? "");
  const [price, setPriceState] = useState(() => startPricing(expense));
  const [payments, setPayments] = useState<Payment[]>(() =>
    expense ? expense.payments.map((p) => payment({ ...p, amount: rupeesInput(p.amount) })) : [payment({ by: host.id, amount: "", paidOn: today, method: "upi", auto: true })],
  );
  const [dueDate, setDueDate] = useState(expense?.dueDate ?? "");
  const [split, setSplit] = useState<SharedSplit>(expense?.split ?? (book.splitting ? "size" : "none"));
  const [who, setWho] = useState(() => (expense?.shares.length ? expense.shares.map((s) => s.person) : sharing.map((p) => p.id)));
  // What is changed on this expense alone. People and non-veg eaters are counted apart.
  const [byKind, setByKind] = useState<Record<string, Changes>>(() => {
    if (!expense) return {};
    const { heads } = keptChanges(expense.split, expense);
    return { [expense.split]: { heads, set: asTyped(expense.shares.filter((s) => s.set || expense.split === "exact")) } };
  });
  const changes = byKind[split] ?? { heads: {}, set: {} };
  const change = (c: Changes) => (setError(null), setByKind({ ...byKind, [split]: c }));
  const [more, setMore] = useState(false);
  const [vendor, setVendor] = useState(expense?.vendor ?? "");
  const [functionId, setFunctionId] = useState(expense?.functionId ?? "");
  const [category, setCategory] = useState<string>(expense?.category ?? "other");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [bill, setBill] = useState<File | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { error, setError, busy, run } = useRun();

  const priced = readPricing(price);
  const total = priced.ok ? priced.breakdown.total : 0;
  const setPrice = (change: Partial<PricingText>) => {
    const next = { ...price, ...change };
    setPriceState(next);
    setError(null);
    const r = readPricing(next);
    setPayments((list) => list.map((p) => (p.auto ? { ...p, amount: r.ok ? rupeesInput(r.breakdown.total) : "" } : p)));
  };
  const setPay = (k: number, change: Partial<Payment>) => (setError(null), setPayments((list) => list.map((p) => (p.key === k ? { ...p, ...change } : p))));
  const left = total - payments.reduce((n, p) => n + (wholeRupees(p.amount) ?? 0), 0);

  // Everyone sharing now, and anyone who already pays or has a share here.
  const list = book.people.filter((p) => p.sharing || who.includes(p.id));
  const payers = book.people.filter((p) => p.sharing || payments.some((x) => x.by === p.id));
  const shares = draftShares({ split, who, heads: changes.heads, set: changes.set, exact: changes.set }, total, book.people);
  const wrong = book.splitting ? rowsProblem(split, total, shares, changes.set) : null;
  const nameOf = (id: string) => (id === host.id ? "You" : (book.people.find((p) => p.id === id)?.name ?? ""));

  // Days never change a share (owner, 31 Dec): say so where someone might expect it.
  const hint = SPLIT_HINT[split] + (familyDays && split === "size" ? " Days don’t change the share: untick anyone who shouldn’t pay." : "");
  const adder = expense?.addedBy && book.people.find((p) => p.id === expense.addedBy)?.name;

  const save = () => {
    const draft: ExpenseDraft = {
      id: expense?.id ?? null,
      version,
      title,
      pricing: price,
      payments: payments.map(({ by, amount, paidOn, method }) => ({ by, amount, paidOn, method })),
      dueDate,
      split,
      who,
      // As counted on the page, so a reply that changes meanwhile doesn't change what is saved.
      heads: Object.fromEntries(shares.map((s) => [s.person, s.weight])),
      set: split === "exact" ? {} : changes.set,
      exact: split === "exact" ? changes.set : {},
      vendor,
      functionId,
      category,
      notes,
    };
    run(
      () => saveSharedExpenseAction(slug, draft),
      async (id) => {
        const up = bill && id ? await uploadBill(slug, id, bill) : null;
        onDone(up && !up.ok ? `${title.trim()} saved, but the bill wasn’t attached: ${up.text}` : `${title.trim()} saved.`);
      },
    );
  };

  return (
    <Modal title={expense ? "Edit expense" : "Add an expense"} onClose={onClose} width="max-w-[45rem]">
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <ModalBody>
          {adder && (
            <p className="wrap-names rounded-[14px] bg-sand-soft px-3.5 py-3">
              <strong className="font-semibold">
                {adder} added this on {addedOn(expense!.createdAt)}.
              </strong>{" "}
              You can change all of it. Everyone sees what you changed.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label>
              <span className="label">What was it for?</span>
              <input className="input" value={title} maxLength={120} placeholder="e.g. Dinner" onChange={(e) => (setTitle(e.target.value), setError(null))} />
            </label>
            <label>
              <span className="label">Amount (₹)</span>
              <input className="input" inputMode="numeric" value={price.price} placeholder="0" onChange={(e) => setPrice({ price: e.target.value })} />
            </label>
          </div>
          {priced.ok && priced.pricing && (
            <p className="-mt-1 text-sm text-ink-soft">
              {pricingLines(priced.pricing).join(" · ")} · <strong className="text-ink">{rs(total)} to pay</strong>
            </p>
          )}

          <fieldset className="min-w-0">
            <legend className="label">Payments so far</legend>
            <div className="flex flex-col gap-2.5">
              {payments.map((p, i) => {
                const label = `payment ${i + 1}`;
                return (
                  <div key={p.key} className="grid grid-cols-2 items-center gap-2 rounded-[14px] bg-sand-soft p-2.5 sm:grid-cols-[1.3fr_1fr_1.25fr_1fr]">
                    {book.splitting ? (
                      <select className="input !w-full" aria-label={`Who paid, ${label}`} value={p.by} onChange={(e) => setPay(p.key, { by: e.target.value })}>
                        {payers.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.host ? (x.name === "You" ? "You" : `${x.name} (you)`) : x.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="wrap-names px-1 font-semibold">{nameOf(p.by)} paid</span>
                    )}
                    <input className="input" inputMode="numeric" placeholder="₹" aria-label={`Amount, ${label}`} value={p.amount} onChange={(e) => setPay(p.key, { amount: e.target.value, auto: false })} />
                    <input className="input min-w-0 max-sm:px-2" type="date" aria-label={`Date, ${label}`} value={p.paidOn} onChange={(e) => setPay(p.key, { paidOn: e.target.value })} />
                    <select className="input" aria-label={`How, ${label}`} value={p.method} onChange={(e) => setPay(p.key, { method: e.target.value })}>
                      {METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m === "bank" ? "Bank" : METHOD_LABEL[m]}
                        </option>
                      ))}
                    </select>
                    <button type="button" aria-label={`Remove ${label}`} onClick={() => setPayments(payments.filter((x) => x !== p))} className="col-span-full min-h-9 justify-self-start px-1 text-sm font-semibold text-kumkum underline underline-offset-[3px]">
                      Remove this payment
                    </button>
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPayments([...payments, payment({ by: host.id, amount: left > 0 ? rupeesInput(left) : "", paidOn: today, method: "upi" })])}
                >
                  {payments.length ? "Another payment" : "Add a payment"}
                </button>
                {total > 0 && left === 0 && <span className="font-semibold text-leaf">Paid in full</span>}
                {left > 0 && (
                  <>
                    <span className="font-semibold text-haldi-deep">{rs(left)} still to pay</span>
                    <label className="flex items-center gap-2 text-sm">
                      due by
                      <input className="input !w-auto" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                    </label>
                  </>
                )}
              </div>
            </div>
          </fieldset>

          {book.splitting && (
            <>
              <Choices
                legend="Split it?"
                name="kind"
                options={SHARED_SPLITS.filter((k) => k !== "veg" || asksVeg || expense?.split === "veg").map((k) => [k, SPLIT_NAME[k]] as const)}
                value={split}
                onPick={(k) => {
                  if (k === split) return;
                  // Another kind starts from equal again; exact amounts from the shares as they stand.
                  setByKind({ ...byKind, [k]: { heads: byKind[k]?.heads ?? {}, set: k === "exact" ? asTyped(shares) : {} } });
                  setSplit(k);
                  setError(null);
                  if (!who.length) setWho(sharing.map((p) => p.id));
                }}
              >
                <p className="mt-2 text-sm text-ink-soft">{hint}</p>
              </Choices>
              {split !== "none" && (
                <ShareRows
                  split={split}
                  total={total}
                  list={list}
                  shares={shares}
                  changes={changes}
                  families={families}
                  familyDays={familyDays}
                  onTick={(id) => {
                    const on = who.includes(id);
                    change({ heads: without(changes.heads, id), set: without(changes.set, id) });
                    // Kept in list order, which decides who takes a spare rupee.
                    setWho(list.filter((x) => (x.id === id ? !on : who.includes(x.id))).map((x) => x.id));
                  }}
                  onChange={change}
                />
              )}
            </>
          )}

          <div>
            <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="min-h-11 text-left font-semibold text-kumkum underline underline-offset-[3px]">
              {more ? "Fewer details" : "More details: vendor, GST, bill, notes"}
            </button>
            {more && (
              <div className="mt-2 flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="label">Category</span>
                    <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                      {SHARED_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {SHARED_CATEGORY_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="label">Vendor {optional}</span>
                    <input className="input" value={vendor} maxLength={120} onChange={(e) => setVendor(e.target.value)} />
                  </label>
                  {functions.length > 1 && (
                    <label className="sm:col-span-2">
                      <span className="label">Function</span>
                      <select className="input" value={functionId} onChange={(e) => setFunctionId(e.target.value)}>
                        <option value="">General</option>
                        {functions.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div>
                    <label className="label" htmlFor="shared-discount">
                      Discount {optional}
                    </label>
                    <div className="flex gap-2">
                      <input id="shared-discount" className="input" inputMode="decimal" value={price.discount} onChange={(e) => setPrice({ discount: e.target.value })} />
                      <select className="input !w-20 shrink-0" aria-label="Discount in" value={price.discountKind} onChange={(e) => setPrice({ discountKind: e.target.value })}>
                        <option value="amount">₹</option>
                        <option value="pct">%</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="shared-gst">
                      GST
                    </label>
                    <div className="flex gap-2">
                      <select id="shared-gst" className="input" value={price.gst} onChange={(e) => setPrice({ gst: e.target.value })}>
                        <option value="">None</option>
                        {GST_RATES.map((r) => (
                          <option key={r} value={r}>
                            {r}%
                          </option>
                        ))}
                        <option value="other">Other</option>
                      </select>
                      {price.gst === "other" && <input className="input !w-20 shrink-0" inputMode="decimal" aria-label="GST rate, per cent" placeholder="%" value={price.gstOther} onChange={(e) => setPrice({ gstOther: e.target.value })} />}
                      {price.gst !== "" && (
                        <select className="input" aria-label="GST is" value={price.gstMode} onChange={(e) => setPrice({ gstMode: e.target.value })}>
                          <option value="included">Included</option>
                          <option value="extra">Extra</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>
                <label>
                  <span className="label">Notes {optional}</span>
                  <input className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
                </label>
                <BillBox slug={slug} expenseId={expense?.id} hasBill={!!expense?.billPath} pending={bill} onPending={setBill} />
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter error={error}>
          {deleting && expense ? (
            <>
              <p className="w-full font-semibold">Delete this expense and its payments?{book.splitting && expense.split !== "none" ? " Everyone’s share is worked out again." : ""}</p>
              <button type="button" onClick={() => setDeleting(false)} className="btn btn-secondary sm:ml-auto">
                Keep it
              </button>
              <button type="button" disabled={busy} onClick={() => run(() => deleteSharedExpenseAction(slug, expense.id), () => onDone(`${expense.title} deleted.`))} className="btn btn-danger">
                Delete
              </button>
            </>
          ) : (
            <>
              {expense && (
                <button type="button" onClick={() => setDeleting(true)} className="btn btn-quiet !text-danger max-sm:!basis-full">
                  Delete expense
                </button>
              )}
              <button type="button" onClick={onClose} className="btn btn-secondary sm:ml-auto">
                Cancel
              </button>
              <button type="submit" disabled={busy || !!wrong} className="btn btn-primary">
                {busy ? "Saving…" : expense ? "Save changes" : "Save expense"}
              </button>
            </>
          )}
        </ModalFooter>
      </form>
    </Modal>
  );
}
