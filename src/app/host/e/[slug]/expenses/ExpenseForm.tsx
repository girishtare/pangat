"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { Check } from "lucide-react";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  checkPayment,
  formatRupees,
  GST_RATES,
  METHOD_LABEL,
  METHODS,
  mulDivRound,
  ONE_PAYER,
  parsePct,
  parseRupees,
  pctText,
  pricingLines,
  readPricing,
  rupeesInput,
  type Expense,
  type Method,
  type PricingText,
} from "@/lib/expenses";
import type { Side } from "@/lib/types";
import { dayOfDate } from "@/lib/when";
import PhoneInput from "../../../../ui/PhoneInput";
import { Alert } from "../../../../ui/kit";
import { useFormAction } from "../../../../ui/useFormAction";
import { Bar } from "./Bar";
import { BillBox, uploadBill } from "./BillBox";
import { deleteExpenseAction, saveExpenseAction, type FormState } from "./actions";
import { SIDE_NAME, sideBadge } from "@/lib/sides";

type Mode = "bride" | "groom" | "shared";
type SplitBy = "pct" | "amount";

/** A payment in the pop-up: saved ones have an id; new ones are saved with the expense. */
interface DraftPayment {
  key: string;
  id?: string;
  paidOn: string;
  amount: number;
  paidBy: Side;
  method: Method;
  note: string | null;
}

export interface FunctionChoice {
  id: string;
  name: string;
}

function todayIst(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

const fromSaved = (e?: Expense): DraftPayment[] => (e?.payments ?? []).map((p) => ({ key: p.id, ...p }));

function startSplit(sides: boolean, e?: Expense) {
  const mode: Mode = !sides ? ONE_PAYER : !e ? "shared" : e.split === "bride" || e.split === "groom" ? e.split : "shared";
  const splitBy: SplitBy = e?.split === "shared_amount" ? "amount" : "pct";
  const bp = e?.split === "shared_pct" ? (e.bridePctBp ?? 5000) : 5000;
  return {
    mode,
    splitBy,
    bridePct: pctText(bp),
    groomPct: pctText(10_000 - bp),
    brideAmt: e ? rupeesInput(e.brideShare) : "",
    groomAmt: e ? rupeesInput(e.groomShare) : "",
  };
}

/** The price, discount and GST boxes, filled from a saved expense. */
function startPricing(e?: Expense): PricingText {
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
    gstMode: p?.gstIncluded ? "included" : "extra",
  };
}

const rupeesOf = (s: string): number | null => {
  const r = parseRupees(s);
  return r.ok ? r.paise : null;
};

/**
 * Add an expense (no `expense`) or edit one, with its payments. `sides`: a
 * wedding, whose two sides share the costs; any other event has one payer and
 * isn't asked who pays.
 */
export function ExpenseForm({
  slug,
  functions,
  sides,
  expense,
  onDone,
}: {
  slug: string;
  functions: FunctionChoice[];
  sides: boolean;
  expense?: Expense;
  onDone?: () => void;
}) {
  const editing = !!expense;
  const [state, action, pending] = useFormAction(saveExpenseAction.bind(null, slug, expense?.id ?? null), { keep: editing });
  const router = useRouter();
  const ids = useId();
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [priceText, setPriceText] = useState(() => startPricing(expense));
  const setPrice = (change: Partial<PricingText>) => setPriceText((s) => ({ ...s, ...change }));
  const [split, setSplit] = useState(() => startSplit(sides, expense));
  const [payments, setPayments] = useState<DraftPayment[]>(() => fromSaved(expense));
  const [draft, setDraft] = useState({ paidOn: todayIst(), amount: "", paidBy: "bride" as Side, method: "upi" as Method, note: "" });
  const [draftError, setDraftError] = useState<string | null>(null);
  // A payment being changed: its row is loaded into the boxes below the list (owner, 18 Nov).
  const [editingKey, setEditingKey] = useState<string | null>(null);
  // Adding: a bill chosen before the expense exists is uploaded once it's saved.
  const [pendingBill, setPendingBill] = useState<File | null>(null);
  const [billNote, setBillNote] = useState<{ ok: boolean; text: string } | null>(null);

  // Once saved, the payments shown are the saved ones (with their ids), so a
  // second save doesn't add the same payment again.
  const savedSig = (expense?.payments ?? []).map((p) => p.id).join(",");
  useEffect(() => {
    if (editing) setPayments(fromSaved(expense));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedSig, editing]);

  // An add form starts again empty after a successful add.
  useEffect(() => {
    if (state?.ok && !editing) {
      const file = pendingBill;
      const newId = state.id;
      setPriceText(startPricing());
      setSplit(startSplit(sides));
      setPayments([]);
      setDraftError(null);
      setPendingBill(null);
      setBillNote(null);
      if (file && newId) {
        setBillNote({ ok: true, text: "Uploading the bill…" });
        void uploadBill(slug, newId, file).then((r) => {
          setBillNote(r);
          router.refresh();
        });
      }
    }
    // Only when a save comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, editing]);

  // What is to be paid, after the discount and GST: everything below works from it.
  const priced = readPricing(priceText);
  const validAmount = priced.ok ? priced.breakdown.total : null;
  const priceError = !priced.ok && priceText.price.trim() !== "" ? priced : null;
  const enteredPrice = rupeesOf(priceText.price);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const due = validAmount !== null ? validAmount - paid : null;

  // Each side's share as it stands, for the bar and the "adds up" line.
  const live = useMemo(() => {
    if (split.mode !== "shared") {
      return { bride: split.mode === "bride" ? validAmount : 0, groom: split.mode === "groom" ? validAmount : 0, error: null as string | null };
    }
    if (split.splitBy === "pct") {
      const bp = parsePct(split.bridePct);
      if (bp === null) return { bride: null, groom: null, error: "Enter the bride's side's share as a percentage from 0 to 100." };
      if (validAmount === null) return { bride: null, groom: null, error: null, bp };
      const b = mulDivRound(validAmount, bp, 10_000);
      return { bride: b, groom: validAmount - b, error: null, bp };
    }
    const b = rupeesOf(split.brideAmt);
    const g = rupeesOf(split.groomAmt);
    if (b === null && split.brideAmt.trim() !== "") return { bride: null, groom: null, error: "Enter the bride's side's share in rupees." };
    if (g === null && split.groomAmt.trim() !== "") return { bride: null, groom: null, error: "Enter the groom's side's share in rupees." };
    const bb = b ?? 0;
    const gg = g ?? 0;
    if (validAmount !== null && bb + gg !== validAmount) return { bride: bb, groom: gg, error: `The two shares must add up to ${formatRupees(validAmount)}.` };
    return { bride: bb, groom: gg, error: null };
  }, [split, validAmount]);

  const pctOf = (part: number | null) => (part !== null && validAmount ? `${pctText(Math.round((part * 10_000) / validAmount))}%` : "");
  const barPct = live.bride !== null && validAmount ? Math.min(100, (live.bride / validAmount) * 100) : split.mode === "groom" ? 0 : 50;

  const setBridePct = (v: string) => {
    const bp = parsePct(v);
    setSplit((s) => ({ ...s, bridePct: v, groomPct: bp === null ? s.groomPct : pctText(10_000 - bp) }));
  };
  const setGroomPct = (v: string) => {
    const bp = parsePct(v);
    setSplit((s) => ({ ...s, groomPct: v, bridePct: bp === null ? s.bridePct : pctText(10_000 - bp) }));
  };
  const setBrideAmt = (v: string) => {
    const p = rupeesOf(v);
    setSplit((s) => ({ ...s, brideAmt: v, groomAmt: p !== null && validAmount !== null && p <= validAmount ? rupeesInput(validAmount - p) : s.groomAmt }));
  };
  const setGroomAmt = (v: string) => {
    const p = rupeesOf(v);
    setSplit((s) => ({ ...s, groomAmt: v, brideAmt: p !== null && validAmount !== null && p <= validAmount ? rupeesInput(validAmount - p) : s.brideAmt }));
  };
  const switchSplitBy = (by: SplitBy) => {
    if (by === split.splitBy) return;
    if (by === "amount") {
      // Carry the percentage over as amounts, when there is a total.
      const bp = parsePct(split.bridePct);
      if (bp !== null && validAmount !== null) {
        const b = mulDivRound(validAmount, bp, 10_000);
        setSplit((s) => ({ ...s, splitBy: by, brideAmt: rupeesInput(b), groomAmt: rupeesInput(validAmount - b) }));
        return;
      }
    } else {
      const b = rupeesOf(split.brideAmt);
      if (b !== null && validAmount !== null && b <= validAmount) {
        const bp = Math.round((b * 10_000) / validAmount);
        setSplit((s) => ({ ...s, splitBy: by, bridePct: pctText(bp), groomPct: pctText(10_000 - bp) }));
        return;
      }
    }
    setSplit((s) => ({ ...s, splitBy: by }));
  };
  const halfEach = () => {
    if (split.splitBy === "pct" || validAmount === null) {
      setSplit((s) => ({ ...s, splitBy: validAmount === null ? "pct" : s.splitBy, bridePct: "50", groomPct: "50" }));
      return;
    }
    const b = mulDivRound(validAmount, 1, 2);
    setSplit((s) => ({ ...s, brideAmt: rupeesInput(b), groomAmt: rupeesInput(validAmount - b) }));
  };

  // One side pays for it all: its payments are that side's (owner, 18 Nov: "Paid by" only for shared ones).
  const payer = (chosen: Side): Side => (split.mode === "shared" ? chosen : split.mode);

  const addPayment = () => {
    const a = rupeesOf(draft.amount);
    if (a === null || a <= 0) return setDraftError("Enter the amount paid, in rupees.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.paidOn)) return setDraftError("Enter the date it was paid.");
    if (due === null) return setDraftError("Enter the total amount first.");
    const old = editingKey ? payments.find((p) => p.key === editingKey) : undefined;
    const err = checkPayment(due + (old?.amount ?? 0), a);
    if (err) return setDraftError(err);
    const next = { paidOn: draft.paidOn, amount: a, paidBy: payer(draft.paidBy), method: draft.method, note: draft.note.trim() || null };
    if (old) {
      const same = old.paidOn === next.paidOn && old.amount === next.amount && old.paidBy === next.paidBy && old.method === next.method && old.note === next.note;
      // A changed payment is saved again as a new one (the old one is removed when the expense is saved).
      setPayments((list) => list.map((p) => (p.key !== old.key || same ? p : { key: `new-${Date.now()}`, ...next })));
      setEditingKey(null);
    } else {
      setPayments((list) => [...list, { key: `new-${Date.now()}-${list.length}`, ...next }]);
    }
    setDraft((d) => ({ ...d, amount: "", note: "" }));
    setDraftError(null);
  };
  const editPayment = (p: DraftPayment) => {
    setEditingKey(p.key);
    setDraft({ paidOn: p.paidOn, amount: rupeesInput(p.amount), paidBy: p.paidBy, method: p.method, note: p.note ?? "" });
    setDraftError(null);
  };
  const stopEditing = () => {
    setEditingKey(null);
    setDraft((d) => ({ ...d, amount: "", note: "" }));
    setDraftError(null);
  };
  const chooseMode = (m: Mode) => {
    setSplit((s) => ({ ...s, mode: m }));
    // Bride's side only / Groom's side only: every payment is that side's.
    if (m !== "shared") setPayments((list) => list.map((p) => (p.paidBy === m ? p : { ...p, key: `new-${Date.now()}-${p.key}`, id: undefined, paidBy: m })));
  };

  const sentPayments = JSON.stringify(
    payments.map((p) => (p.id ? { id: p.id, paidOn: p.paidOn, amount: p.amount, paidBy: p.paidBy, method: p.method, note: p.note } : { paidOn: p.paidOn, amount: p.amount, paidBy: p.paidBy, method: p.method, note: p.note })),
  );

  const close = (el: HTMLElement) => {
    el.closest("dialog")?.close();
    onDone?.();
  };

  return (
    <form onSubmit={action} className="mt-4 space-y-4">
      <label className="block">
        <span className="label">What is it?</span>
        <input name="title" required maxLength={120} defaultValue={expense?.title ?? ""} className="input" placeholder={sides ? "Catering, hall hire, mandap decor…" : "Food, hall hire, music…"} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">
            Vendor <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input name="vendor" maxLength={120} defaultValue={expense?.vendor ?? ""} className="input" placeholder="Annapurna Caterers" />
        </label>
        <label className="block">
          <span className="label">
            Vendor&apos;s phone <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <PhoneInput name="vendorPhone" label="Vendor's phone" defaultValue={expense?.vendorPhone} />
        </label>
        {/* A party with one function has nothing to choose between. */}
        {!sides && functions.length <= 1 ? (
          <input type="hidden" name="functionId" value={expense?.functionId ?? ""} />
        ) : (
          <label className="block">
            <span className="label">Function</span>
            <select name="functionId" defaultValue={expense?.functionId ?? ""} className="input">
              <option value="">General (not one function)</option>
              {functions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="label">Category</span>
          <select name="category" required defaultValue={expense?.category ?? ""} className="input">
            <option value="" disabled>
              Choose a category
            </option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="min-w-0 rounded-[14px] border border-line px-4 pb-4 pt-1">
        <legend className="px-1 font-display text-base text-ink">Amount</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="label">Price</span>
            <span className="relative block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true">
                ₹
              </span>
              <input
                name="amount"
                required
                inputMode="decimal"
                autoComplete="off"
                value={priceText.price}
                onChange={(e) => setPrice({ price: e.target.value })}
                onBlur={() => enteredPrice !== null && setPrice({ price: rupeesInput(enteredPrice) })}
                className="input pl-8 font-semibold"
                placeholder="1,20,000"
              />
            </span>
          </label>
          <div>
            <label className="label" htmlFor={`${ids}-discount`}>
              Discount <span className="font-normal text-ink-soft">(optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                id={`${ids}-discount`}
                name="discount"
                inputMode="decimal"
                autoComplete="off"
                value={priceText.discount}
                onChange={(e) => setPrice({ discount: e.target.value })}
                className="input min-w-0 flex-1"
              />
              <select name="discountKind" aria-label="Discount in rupees or per cent" value={priceText.discountKind} onChange={(e) => setPrice({ discountKind: e.target.value })} className="input w-20! shrink-0">
                <option value="amount">₹</option>
                <option value="pct">%</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor={`${ids}-gst`}>
              GST
            </label>
            <div className="flex gap-2">
              <select id={`${ids}-gst`} name="gst" value={priceText.gst} onChange={(e) => setPrice({ gst: e.target.value })} className="input min-w-0 flex-1">
                <option value="">None</option>
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
                <option value="other">Other</option>
              </select>
              {priceText.gst === "other" && (
                <input
                  name="gstOther"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="GST rate, per cent"
                  placeholder="%"
                  value={priceText.gstOther}
                  onChange={(e) => setPrice({ gstOther: e.target.value })}
                  className="input w-20! shrink-0"
                />
              )}
            </div>
          </div>
        </div>

        <input type="hidden" name="gstMode" value={priceText.gstMode} />
        {priceText.gst !== "" && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">The price</span>
            <div role="group" aria-label="Is GST in the price?" className="inline-flex gap-1 rounded-xl bg-paper-deep p-1">
              {(["extra", "included"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={priceText.gstMode === m}
                  onClick={() => setPrice({ gstMode: m })}
                  className={`min-h-10 rounded-lg px-3.5 text-sm font-bold ${priceText.gstMode === m ? "bg-card text-kumkum shadow-sm" : "text-ink hover:bg-card/70"}`}
                >
                  {m === "extra" ? "GST extra" : "GST included"}
                </button>
              ))}
            </div>
          </div>
        )}

        {priceError ? (
          <p className="mt-3 text-sm font-semibold text-danger" role="alert">
            {priceError.message}
          </p>
        ) : (
          priced.ok && (
            <p className="mt-3" aria-live="polite">
              {priced.pricing && <span className="block text-sm text-ink-soft">{pricingLines(priced.pricing).join(" · ")}</span>}
              Total to pay <strong>{formatRupees(priced.breakdown.total)}</strong>
            </p>
          )
        )}
      </fieldset>

      {sides && (
        <fieldset className="min-w-0 rounded-[14px] border border-line px-4 pb-4 pt-1">
          <legend className="px-1 font-display text-base text-ink">Who pays for it</legend>
          <input type="hidden" name="split" value={split.mode} />
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {(["bride", "groom", "shared"] as const).map((m) => (
              <label key={m} className="choice relative min-h-12">
                <input type="radio" name="splitMode" value={m} checked={split.mode === m} onChange={() => chooseMode(m)} />
                {split.mode === m && <Check className="h-4 w-4" aria-hidden="true" />}
                {m === "shared" ? "Shared" : `${SIDE_NAME[m]} only`}
              </label>
            ))}
          </div>

          {split.mode === "shared" && (
            <div className="mt-4 space-y-3">
              <input type="hidden" name="splitBy" value={split.splitBy} />
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold">Split by</span>
                <div role="group" aria-label="Split by" className="inline-flex gap-1 rounded-xl bg-paper-deep p-1">
                  {(["pct", "amount"] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      aria-pressed={split.splitBy === b}
                      onClick={() => switchSplitBy(b)}
                      className={`min-h-10 rounded-lg px-3.5 text-sm font-bold ${split.splitBy === b ? "bg-card text-kumkum shadow-sm" : "text-ink hover:bg-card/70"}`}
                    >
                      {b === "pct" ? "Percentage" : "Amount"}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={halfEach} className="btn btn-secondary btn-sm min-h-11">
                  Half each
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["bride", "groom"] as const).map((side) => {
                  const pctMode = split.splitBy === "pct";
                  const value = pctMode ? (side === "bride" ? split.bridePct : split.groomPct) : side === "bride" ? split.brideAmt : split.groomAmt;
                  const onChange = pctMode ? (side === "bride" ? setBridePct : setGroomPct) : side === "bride" ? setBrideAmt : setGroomAmt;
                  const part = side === "bride" ? live.bride : live.groom;
                  const beside = pctMode ? (part !== null ? formatRupees(part) : "") : pctOf(part);
                  return (
                    <label key={side} className="block">
                      <span className={`label ${side === "bride" ? "text-kumkum" : "text-haldi-deep"}`}>{SIDE_NAME[side]}</span>
                      <span className="relative block">
                        {!pctMode && (
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true">
                            ₹
                          </span>
                        )}
                        <input
                          name={pctMode ? (side === "bride" ? "bridePct" : undefined) : side}
                          inputMode="decimal"
                          autoComplete="off"
                          value={value}
                          onChange={(e) => onChange(e.target.value)}
                          aria-label={`${SIDE_NAME[side]}'s share${pctMode ? " (per cent)" : " (rupees)"}`}
                          className={`input font-semibold ${pctMode ? "pr-32" : "pl-8 pr-16"}`}
                        />
                        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-soft">
                          {pctMode ? `% ${beside ? `· ${beside}` : ""}` : beside}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <Bar bridePct={barPct} />
              {live.error ? (
                <p className="text-sm font-semibold text-danger" role="alert">
                  {live.error}
                </p>
              ) : validAmount !== null ? (
                <p className="flex items-center gap-1 text-sm font-semibold text-leaf">
                  <Check className="h-4 w-4" aria-hidden="true" /> Adds up to {formatRupees(validAmount)}
                </p>
              ) : null}
            </div>
          )}
        </fieldset>
      )}

      <fieldset className="min-w-0 rounded-[14px] border border-line px-4 pb-4 pt-1">
        <legend className="px-1 font-display text-base text-ink">Payments</legend>
        <input type="hidden" name="payments" value={sentPayments} />
        {payments.length > 0 && (
          <div className="relative mt-2 overflow-x-auto">{/* relative: keeps the screen-reader-only header inside the scroll box */}
            <table className="table-p">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Amount</th>
                  {split.mode === "shared" && <th scope="col">Paid by</th>}
                  <th scope="col">How</th>
                  <th scope="col">
                    <span className="sr-only">Edit or remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.key} className={p.key === editingKey ? "bg-haldi-soft" : undefined}>
                    <td className="whitespace-nowrap">{dayOfDate(p.paidOn)}</td>
                    <td className="whitespace-nowrap font-semibold">{formatRupees(p.amount)}</td>
                    {split.mode === "shared" && (
                      <td>
                        <span className={`badge ${sideBadge(p.paidBy)}`}>{SIDE_NAME[p.paidBy]}</span>
                      </td>
                    )}
                    <td>
                      {METHOD_LABEL[p.method]}
                      {p.note ? ` · ${p.note}` : ""}
                      {!p.id && <span className="block text-xs text-ink-soft">not saved yet</span>}
                    </td>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => editPayment(p)}
                        className="inline-flex min-h-11 items-center px-2 font-bold text-kumkum underline"
                        aria-label={`Edit the payment of ${formatRupees(p.amount)} on ${dayOfDate(p.paidOn)}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (p.key === editingKey) stopEditing();
                          setPayments((list) => list.filter((x) => x.key !== p.key));
                        }}
                        className="inline-flex min-h-11 items-center px-2 font-bold text-kumkum underline"
                        aria-label={`Remove the payment of ${formatRupees(p.amount)} on ${dayOfDate(p.paidOn)}`}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {editingKey && <p className="mt-3 text-sm font-semibold text-haldi-deep">Changing the payment highlighted above.</p>}
        <div
          className={`mt-3 grid grid-cols-2 items-end gap-3 ${
            split.mode === "shared" ? "sm:grid-cols-[9.5rem_8rem_minmax(0,1fr)_minmax(0,1fr)_auto]" : "sm:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
          }`}
        >
          <label className="block">
            <span className="label">Date</span>
            <input type="date" value={draft.paidOn} onChange={(e) => setDraft((d) => ({ ...d, paidOn: e.target.value }))} className="input" />
          </label>
          <label className="block">
            <span className="label">Amount</span>
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true">
                ₹
              </span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={draft.amount}
                onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPayment();
                  }
                }}
                className="input pl-7"
              />
            </span>
          </label>
          {split.mode === "shared" && (
            <label className="block">
              <span className="label">Paid by</span>
              <select value={draft.paidBy} onChange={(e) => setDraft((d) => ({ ...d, paidBy: e.target.value as Side }))} className="input">
                <option value="bride">{SIDE_NAME.bride}</option>
                <option value="groom">{SIDE_NAME.groom}</option>
              </select>
            </label>
          )}
          <label className="block">
            <span className="label">How</span>
            <select value={draft.method} onChange={(e) => setDraft((d) => ({ ...d, method: e.target.value as Method }))} className="input">
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
          <div className={`flex gap-2 ${split.mode === "shared" ? "col-span-2 sm:col-span-1" : ""}`}>
            <button type="button" onClick={addPayment} className="btn btn-secondary min-h-11 flex-1 whitespace-nowrap">
              {editingKey ? "Update" : "Add"}
            </button>
            {editingKey && (
              <button type="button" onClick={stopEditing} className="btn btn-quiet btn-sm min-h-11">
                Cancel
              </button>
            )}
          </div>
          <label className={`col-span-2 block ${split.mode === "shared" ? "sm:col-span-5" : "sm:col-span-4"}`}>
            <span className="label">
              Note <span className="font-normal text-ink-soft">(optional)</span>
            </span>
            <input
              value={draft.note}
              maxLength={200}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
              className="input"
              placeholder="advance, second instalment…"
            />
          </label>
        </div>
        {draftError && (
          <p className="mt-2 text-sm font-semibold text-danger" role="alert">
            {draftError}
          </p>
        )}
        {payments.some((p) => !p.id) && <p className="hint mt-2">New and changed payments are saved when you save the expense.</p>}

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <p>
            Paid <strong>{formatRupees(paid)}</strong>
            {due !== null && (
              <>
                {" "}
                · Still due <strong className={due > 0 ? "text-haldi-deep" : "text-leaf"}>{formatRupees(Math.max(0, due))}</strong>
              </>
            )}
          </p>
          {due !== null && due < 0 && (
            <p className="text-sm font-semibold text-danger" role="alert">
              The payments come to more than the total.
            </p>
          )}
          <label className="flex items-center gap-2">
            <span className="text-sm font-semibold">Rest due by</span>
            <input type="date" name="dueDate" defaultValue={expense?.dueDate ?? ""} className="input w-auto" />
          </label>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <BillBox slug={slug} expenseId={expense?.id} hasBill={!!expense?.billPath} pending={pendingBill} onPending={setPendingBill} />
        <label className="block">
          <span className="label">
            Notes <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <textarea name="notes" maxLength={1000} rows={4} defaultValue={expense?.notes ?? ""} className="input min-h-28" placeholder={sides ? "Includes the stage and the entrance arch." : undefined} />
        </label>
      </div>

      {state && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      {billNote && <Alert tone={billNote.ok ? "success" : "error"}>{billNote.text}</Alert>}
      {deleteError && <Alert tone="error">{deleteError}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        {expense ? (
          <button
            type="button"
            disabled={deleting}
            onClick={(e) => {
              const el = e.currentTarget;
              const n = expense.payments.length;
              if (!confirm(`Delete "${expense.title}"${n ? ` and its ${n} payment${n === 1 ? "" : "s"}` : ""}? This can't be undone.`)) return;
              startDelete(async () => {
                const r = await deleteExpenseAction(slug, expense.id);
                if (r && !r.ok) {
                  setDeleteError(r.message);
                  return;
                }
                close(el);
                router.refresh();
              });
            }}
            className="inline-flex min-h-11 items-center font-bold text-kumkum underline"
          >
            {deleting ? "Deleting…" : "Delete expense"}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-3">
          <button type="button" onClick={(e) => close(e.currentTarget)} className="btn btn-secondary">
            {state?.ok ? "Close" : "Cancel"}
          </button>
          <button type="submit" disabled={pending} className="btn btn-primary">
            {pending ? "Saving…" : editing ? "Save expense" : "Add expense"}
          </button>
        </div>
      </div>
    </form>
  );
}
