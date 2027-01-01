import { Camera, ChevronDown, ChevronRight, ChevronUp, Plus, Users, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { AppHostEvent } from "@lib/appApi";
import { asTyped, rowsProblem, startPricing, without, type Changes } from "@lib/costForm";
import { formatRupees as rs, GST_RATES, METHOD_LABEL, METHODS, pricingLines, readPricing, rupeesInput, type Method, type PricingText } from "@lib/expenses";
import {
  draftShares, keptChanges, MAX_FAMILY, SHARED_CATEGORIES, SHARED_CATEGORY_LABEL, SHARED_SPLITS, shareSummary, SPLIT_HINT, SPLIT_NAME, usualCount, wholeRupees,
  type Person, type Share, type SharedBook, type SharedExpense, type SharedSplit,
} from "@lib/sharedExpenses";
import { todayIst } from "@lib/todo";
import { daysLine } from "@lib/trip";
import { dayMonth } from "@lib/when";
import { sendBill, useSaving } from "./api";
import { PickBill, WaitingBill, type Chosen } from "./Bill";
import { asksVeg } from "./families";
import { usePhoneBack } from "./phoneBack";
import type { FormPage } from "./Reply";
import { Box, Chips, Clash, Count, Head, many, Row, Section } from "./ui";

// An expense, added or changed by the host. The website's form, one thing below
// the other; the website does the checking.

interface Payment {
  key: number;
  by: string;
  amount: string;
  paidOn: string;
  method: string;
  /** Still the whole amount, whatever that becomes. */
  auto?: boolean;
}

type Props = FormPage & { e: AppHostEvent };
const bookOf = (e: AppHostEvent) => (e.costs as Extract<AppHostEvent["costs"], { is: "shared" }>).book;
const youOr = (p?: Person) => (!p ? "Someone" : p.host ? "You" : p.name);

export function CostForm({ x, ...page }: Props & { x?: SharedExpense }) {
  // Starts over with what someone else saved, when that is what they choose.
  const [from, setFrom] = useState({ x, turn: 0 });
  return <Fields key={from.turn} {...page} x={from.x} restart={(now) => setFrom({ x: now, turn: from.turn + 1 })} />;
}

function Fields({ e, x, back, put, done, restart }: Props & { x?: SharedExpense; restart: (x: SharedExpense) => void }) {
  // As it was when this opened; a refresh meanwhile doesn't move the boxes.
  const [book, setBook] = useState<SharedBook>(() => bookOf(e));
  const host = book.people.find((p) => p.host)!;
  const sharing = book.people.filter((p) => p.sharing);
  const key = useRef(0);
  const payment = (p: Omit<Payment, "key">): Payment => ({ key: key.current++, ...p });
  const today = todayIst();

  const [version, setVersion] = useState(x?.version ?? 0);
  const [title, setTitle] = useState(x?.title ?? "");
  const [price, setPriceState] = useState(() => startPricing(x));
  const [payments, setPayments] = useState<Payment[]>(() => (x ? x.payments.map((p) => payment({ ...p, amount: rupeesInput(p.amount) })) : [payment({ by: host.id, amount: "", paidOn: today, method: "upi", auto: true })]));
  /** The payment being changed. */
  const [openPay, setOpenPay] = useState<number | null>(null);
  const [inParts, setInParts] = useState(!!x);
  const [dueDate, setDueDate] = useState(x?.dueDate ?? "");
  const [split, setSplit] = useState<SharedSplit>(x?.split ?? (book.splitting ? "size" : "none"));
  const [who, setWho] = useState(() => (x?.shares.length ? x.shares.map((s) => s.person) : sharing.map((p) => p.id)));
  const [byKind, setByKind] = useState<Record<string, Changes>>(() =>
    x ? { [x.split]: { heads: keptChanges(x.split, x).heads, set: asTyped(x.shares.filter((s) => s.set || x.split === "exact")) } } : {},
  );
  const changes = byKind[split] ?? { heads: {}, set: {} };
  const [more, setMore] = useState(false);
  const [vendor, setVendor] = useState(x?.vendor ?? "");
  const [functionId, setFunctionId] = useState(x?.functionId ?? "");
  const [category, setCategory] = useState<string>(x?.category ?? "other");
  const [notes, setNotes] = useState(x?.notes ?? "");
  const [bill, setBill] = useState<Chosen | null>(null);
  const [billProblem, setBillProblem] = useState<string | null>(null);
  const [splitPage, setSplitPage] = useState(false);
  const [theirs, setTheirs] = useState<SharedExpense | null>(null);
  const again = useRef(false);
  const { busy, setBusy, error, setError, send } = useSaving(e.slug, put);
  usePhoneBack(() => setSplitPage(false), splitPage);

  const edit = <T,>(f: (v: T) => void) => (v: T) => (setError(null), f(v));
  const priced = readPricing(price);
  const total = priced.ok ? priced.breakdown.total : 0;
  const setPrice = (p: Partial<PricingText>) => {
    const next = { ...price, ...p };
    setPriceState(next);
    setError(null);
    const r = readPricing(next);
    setPayments((list) => list.map((q) => (q.auto ? { ...q, amount: r.ok ? rupeesInput(r.breakdown.total) : "" } : q)));
  };
  const setPay = (k: number, p: Partial<Payment>) => (setError(null), setPayments((list) => list.map((q) => (q.key === k ? { ...q, ...p } : q))));
  const left = total - payments.reduce((n, p) => n + (wholeRupees(p.amount) ?? 0), 0);

  const list = book.people.filter((p) => p.sharing || who.includes(p.id));
  const payers = book.people.filter((p) => (book.splitting ? p.sharing : p.host) || payments.some((q) => q.by === p.id));
  const shares = draftShares({ split, who, heads: changes.heads, set: changes.set, exact: changes.set }, total, book.people);
  const wrong = book.splitting ? rowsProblem(split, total, shares, changes.set) : null;
  const change = (c: Changes) => (setError(null), setByKind({ ...byKind, [split]: c }));
  const veg = asksVeg(e);
  const functions = e.kind === "trip" ? [] : e.functions;
  const adder = x?.addedBy ? book.people.find((p) => p.id === x.addedBy)?.name : null;

  const save = async (over = version) => {
    setTheirs(null);
    const r = await send({
      do: "cost",
      splitting: book.splitting,
      ...(again.current && { again: true }),
      cost: {
        id: x?.id ?? null, version: over, title, pricing: price, dueDate, split, who,
        payments: payments.map(({ by, amount, paidOn, method }) => ({ by, amount, paidOn, method })),
        // As counted on the page, so a reply that changes meanwhile doesn't change what is saved.
        heads: Object.fromEntries(shares.map((s) => [s.person, s.weight])),
        set: split === "exact" ? {} : changes.set,
        exact: split === "exact" ? changes.set : {},
        vendor, functionId, category, notes,
      },
    });
    if (!r.ok) {
      if (r.lost) again.current = true;
      if (!r.changed || r.event?.as !== "host" || r.event.costs?.is !== "shared") return;
      const now = r.event.costs.book;
      setBook(now);
      if (!x) return;
      const mine = now.expenses.find((q) => q.id === x.id);
      if (!mine) return setError("Someone deleted this expense while you had it open. Nothing was saved.");
      if (mine.version !== over) setTheirs(mine);
      return;
    }
    let event = r.event;
    let said = `${title.trim()} saved.`;
    if (bill && r.id) {
      setBusy(true);
      const sent = await sendBill(e.slug, r.id, bill.file);
      if (sent.ok) event = sent.event;
      else said = `${title.trim()} is saved, but the bill isn’t. Open it to add the bill again.`;
    }
    done(event, said);
  };

  const pickSplit = (k: SharedSplit) => {
    if (k === split) return;
    // Another kind starts from equal again; exact amounts from the shares as they stand.
    setByKind({ ...byKind, [k]: { heads: byKind[k]?.heads ?? {}, set: k === "exact" ? asTyped(shares) : {} } });
    setSplit(k);
    setError(null);
    if (!who.length) setWho(sharing.map((p) => p.id));
  };
  const pickBill = (b: Chosen | string) => (typeof b === "string" ? setBillProblem(b) : (setBillProblem(null), setBill(b)));
  const splitting = (
    <SplitRows
      {...{ split, total, list, shares, changes }}
      kinds={SHARED_SPLITS.filter((k) => k !== "veg" || veg || x?.split === "veg")}
      days={(p) => {
        const f = e.kind === "trip" && e.costs?.is === "shared" ? e.costs.edit?.families.find((q) => q.id === p.householdId && q.coming) : undefined;
        return f ? daysLine(e.functions.map((d) => ({ name: d.name, heads: f.heads?.[d.id] ?? 0 }))) : null;
      }}
      hint={SPLIT_HINT[split] + (e.kind === "trip" && split === "size" ? " Days don’t change the share: untick anyone who shouldn’t pay." : "")}
      replied={(p) => !!(e.costs?.is === "shared" && e.costs.edit?.families.some((q) => q.id === p.householdId && q.coming))}
      onSplit={pickSplit}
      onTick={(id) => {
        const on = who.includes(id);
        change({ heads: without(changes.heads, id), set: without(changes.set, id) });
        // Kept in list order, which decides who takes a spare rupee.
        setWho(list.filter((p) => (p.id === id ? !on : who.includes(p.id))).map((p) => p.id));
      }}
      onChange={change}
    />
  );
  const adds = total > 0 && split !== "none" && book.splitting && <p role="status" className={wrong ? "error" : "sumline"}>{wrong ?? shareSummary(split, total, shares)}</p>;

  if (splitPage) {
    return (
      <div className="page">
        <Head title="Split" back={() => setSplitPage(false)} />
        <main>{splitting}</main>
        <div className="foot">
          {adds}
          <button type="button" className="btn" onClick={() => setSplitPage(false)}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="page" noValidate onSubmit={(q: FormEvent) => (q.preventDefault(), save())}>
      <Head
        title={x ? "Edit expense" : "Add expense"}
        back={back}
        right={
          <PickBill camera className="icon" label="Take a photo of the bill" pick={pickBill}>
            <Camera size={24} aria-hidden />
          </PickBill>
        }
      />
      <main>
        {x && <p className="soft small">{adder && `${adder} added this. `}You can change all of it.{book.splitting && " Everyone sees what you changed."}</p>}
        <Box label="What was it for?">
          <input className="field" name="title" value={title} maxLength={120} autoComplete="off" autoCapitalize="sentences" onChange={(q) => edit(setTitle)(q.target.value)} />
        </Box>
        <div className="two">
          <Box label="Amount (₹)">
            <input className="field" name="amount" inputMode="numeric" value={price.price} autoComplete="off" onChange={(q) => setPrice({ price: q.target.value })} />
          </Box>
          {!inParts ? (
            <Box label="Who paid">
              <select className="field" name="payer" value={payments[0]?.by ?? ""} onChange={(q) => (setError(null), setPayments(q.target.value ? [{ ...payment({ amount: rupeesInput(total || null), paidOn: today, method: "upi", auto: true, by: "" }), ...payments[0], by: q.target.value }] : []))}>
                {payers.map((p) => (
                  <option key={p.id} value={p.id}>{youOr(p)}</option>
                ))}
                <option value="">Nobody yet</option>
              </select>
            </Box>
          ) : (
            <Category value={category} set={edit(setCategory)} />
          )}
        </div>
        {priced.ok && priced.pricing && (
          <p className="small soft">
            {pricingLines(priced.pricing).join(" · ")} · <b>{rs(total)} to pay</b>
          </p>
        )}

        {inParts ? (
          <Section title="Payments so far">
            {payments.length > 0 && (
              <div className="card">
                {payments.map((p, i) => {
                  const paid = wholeRupees(p.amount);
                  const on = openPay === p.key;
                  return (
                    <div key={p.key} className="lined">
                      <div className="row">
                        <button type="button" className="grow line-btn" aria-expanded={on} onClick={() => setOpenPay(on ? null : p.key)}>
                          <span style={{ display: "block" }}>{youOr(book.people.find((q) => q.id === p.by))} paid {paid ? rs(paid) : "…"}</span>
                          <span className="small soft" style={{ display: "block" }}>{[p.paidOn && dayMonth(p.paidOn), METHOD_LABEL[p.method as Method]].filter(Boolean).join(", ")}. {on ? "Tap to close" : "Tap to change"}</span>
                        </button>
                        <button type="button" className="icon" aria-label={`Remove payment ${i + 1}`} onClick={() => (setError(null), setPayments(payments.filter((q) => q !== p)))}>
                          <X size={24} aria-hidden />
                        </button>
                      </div>
                      {on && (
                        <div className="pad two" style={{ paddingTop: 0 }}>
                          {payers.length > 1 && (
                            <Box label="Who paid">
                              <select className="field" value={p.by} onChange={(q) => setPay(p.key, { by: q.target.value })}>
                                {payers.map((q) => (
                                  <option key={q.id} value={q.id}>{youOr(q)}</option>
                                ))}
                              </select>
                            </Box>
                          )}
                          <Box label="Amount (₹)">
                            <input className="field" inputMode="numeric" value={p.amount} onChange={(q) => setPay(p.key, { amount: q.target.value, auto: false })} />
                          </Box>
                          <Box label="Date">
                            <input className="field" type="date" value={p.paidOn} onChange={(q) => setPay(p.key, { paidOn: q.target.value })} />
                          </Box>
                          <Box label="How">
                            <select className="field" value={p.method} onChange={(q) => setPay(p.key, { method: q.target.value })}>
                              {METHODS.map((m) => (
                                <option key={m} value={m}>{METHOD_LABEL[m]}</option>
                              ))}
                            </select>
                          </Box>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <div className="apart">
              <button
                type="button"
                className="btn text"
                onClick={() => {
                  const p = payment({ by: host.id, amount: left > 0 ? rupeesInput(left) : "", paidOn: today, method: "upi" });
                  setError(null);
                  setPayments([...payments, p]);
                  setOpenPay(p.key);
                }}
              >
                <Plus size={20} aria-hidden /> Add a payment
              </button>
              {total > 0 && left === 0 && <span className="small gets">Paid in full</span>}
              {left > 0 && <span className="small owes">{rs(left)} still to pay</span>}
            </div>
            {left > 0 && (
              <Box label="The rest is due by (optional)">
                <input className="field" type="date" value={dueDate} onChange={(q) => edit(setDueDate)(q.target.value)} />
              </Box>
            )}
          </Section>
        ) : (
          <p>
            <button type="button" className="btn text" onClick={() => (setInParts(true), setOpenPay(payments[0]?.key ?? null))}>
              Paid in parts, in cash or on another day?
            </button>
          </p>
        )}

        {book.splitting &&
          (x ? (
            <Section title="Split">
              <div className="card">
                <Row lead={<Users size={24} aria-hidden />} title={SPLIT_NAME[split]} sub={adds ? (wrong ?? shareSummary(split, total, shares)) : null} end={<ChevronRight size={20} aria-hidden />} onClick={() => setSplitPage(true)} />
              </div>
            </Section>
          ) : (
            splitting
          ))}

        <WaitingBill bill={bill} problem={billProblem} has={!!x?.billPath} set={setBill} pick={pickBill} />

        <section className="sect">
          <button type="button" className="btn text start" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? <ChevronUp size={20} aria-hidden /> : <ChevronDown size={20} aria-hidden />} {more ? "Fewer details" : "More details: GST, vendor, notes"}
          </button>
          {more && (
            <>
              {!inParts && <Category value={category} set={edit(setCategory)} />}
              {functions.length > 1 && (
                <Box label="Function">
                  <select className="field" value={functionId} onChange={(q) => edit(setFunctionId)(q.target.value)}>
                    <option value="">General</option>
                    {functions.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </Box>
              )}
              <div className="two">
                <Box label="Discount (optional)">
                  <input className="field" inputMode="decimal" value={price.discount} onChange={(q) => setPrice({ discount: q.target.value })} />
                </Box>
                <Box label="Discount is">
                  <select className="field" value={price.discountKind} onChange={(q) => setPrice({ discountKind: q.target.value })}>
                    <option value="amount">In ₹</option>
                    <option value="pct">In %</option>
                  </select>
                </Box>
                <Box label="GST">
                  <select className="field" value={price.gst} onChange={(q) => setPrice({ gst: q.target.value })}>
                    <option value="">None</option>
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>{r}%</option>
                    ))}
                    <option value="other">Other</option>
                  </select>
                </Box>
                {price.gst === "other" && (
                  <Box label="GST rate (%)">
                    <input className="field" inputMode="decimal" value={price.gstOther} onChange={(q) => setPrice({ gstOther: q.target.value })} />
                  </Box>
                )}
                {price.gst !== "" && (
                  <Box label="GST is">
                    <select className="field" value={price.gstMode} onChange={(q) => setPrice({ gstMode: q.target.value })}>
                      <option value="included">In the amount</option>
                      <option value="extra">On top of it</option>
                    </select>
                  </Box>
                )}
              </div>
              <Box label="Vendor (optional)">
                <input className="field" value={vendor} maxLength={120} autoComplete="off" onChange={(q) => edit(setVendor)(q.target.value)} />
              </Box>
              <Box label="Notes (optional)">
                <textarea className="field" value={notes} maxLength={500} onChange={(q) => edit(setNotes)(q.target.value)} />
              </Box>
            </>
          )}
        </section>
      </main>
      <div className="foot">
        {error ? <p className="error" role="alert">{error}</p> : !x && adds}
        {theirs ? (
          <Clash busy={busy} theirs={() => restart(theirs)} mine={() => (setVersion(theirs.version), save(theirs.version))} />
        ) : (
          <button className="btn" disabled={busy || !!wrong}>
            {busy ? "Saving" : x ? "Save changes" : "Save expense"}
          </button>
        )}
      </div>
    </form>
  );
}

const Category = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <Box label="Category">
    <select className="field" value={value} onChange={(q) => set(q.target.value)}>
      {SHARED_CATEGORIES.map((c) => (
        <option key={c} value={c}>{SHARED_CATEGORY_LABEL[c]}</option>
      ))}
    </select>
  </Box>
);

const SHORT: Record<SharedSplit, string> = { size: "Per person", equal: "Per family", veg: "Non-veg", exact: "Exact", none: "Don’t split" };

/** How it is split and who pays what: any share can be typed over, and the others share the rest. */
function SplitRows({
  split, total, list, shares, changes, kinds, hint, days, replied, onSplit, onTick, onChange,
}: {
  split: SharedSplit;
  total: number;
  list: Person[];
  shares: Share[];
  changes: Changes;
  kinds: SharedSplit[];
  hint: string;
  days: (p: Person) => string | null;
  replied: (p: Person) => boolean;
  onSplit: (k: SharedSplit) => void;
  onTick: (id: string) => void;
  onChange: (c: Changes) => void;
}) {
  // The box being typed in shows what was typed, even when that is nothing.
  const [typing, setTyping] = useState<string | null>(null);
  const counted = split === "size" || split === "veg";
  const exact = split === "exact";
  const { heads, set } = changes;
  const isSet = (id: string) => !exact && !!set[id]?.trim();
  const moved = (p: Person) => counted && heads[p.id] !== undefined && heads[p.id] !== usualCount(split, p);
  const changed = !exact && list.some((p) => shares.some((s) => s.person === p.id) && (isSet(p.id) || moved(p)));
  return (
    <>
      <Section title="Split">
        <Chips label="Split" items={kinds.map((k): [SharedSplit, string] => [k, SHORT[k]])} current={split} pick={onSplit} />
        <p className="small soft">{hint}</p>
      </Section>
      {split !== "none" && (
        <Section title="Who shares it">
          <div className="card">
            {list.map((p) => {
              const part = shares.find((s) => s.person === p.id);
              const note = [days(p), part && !counted && many(p.size, "person", "people"), part && moved(p) && `${replied(p) ? "Reply says" : "Usually"} ${usualCount(split, p)}`, part && isSet(p.id) && "Set by you"].filter(Boolean).join(" · ");
              return (
                <div key={p.id} className="row low sharer">
                  <label className="tick">
                    <input type="checkbox" checked={!!part} onChange={() => onTick(p.id)} />
                    <span className="grow">
                      {youOr(p)}
                      {note && <span className="small soft" style={{ display: "block" }}>{note}</span>}
                    </span>
                  </label>
                  {part ? (
                    <span className="part">
                      {counted && (
                        <Count
                          name={split === "veg" ? `Non-veg in ${p.name}’s family` : `People in ${p.name}’s family`}
                          value={part.weight}
                          min={split === "veg" ? 0 : 1}
                          max={MAX_FAMILY}
                          change={(v) => onChange({ heads: { ...heads, [p.id]: v }, set })}
                        />
                      )}
                      <input
                        className={`field pays${isSet(p.id) ? " set" : ""}`}
                        inputMode="numeric"
                        aria-label={`${p.name} pays, in rupees`}
                        placeholder="₹0"
                        value={typing === p.id || exact || isSet(p.id) ? (set[p.id] ?? "") : rupeesInput(part.share)}
                        onChange={(q) => (setTyping(p.id), onChange({ heads, set: { ...set, [p.id]: q.target.value } }))}
                        onBlur={() => setTyping(null)}
                      />
                    </span>
                  ) : (
                    <span className="small soft">Not in this</span>
                  )}
                </div>
              );
            })}
          </div>
          {!exact && total > 0 && <p className="small soft">Type over an amount to change it. The others share the rest.</p>}
          {changed && (
            <button type="button" className="btn text start" onClick={() => onChange({ heads: {}, set: {} })}>
              Undo all changes
            </button>
          )}
          {counted && changed && <p className="small soft">A number of people changed here is for this expense only.</p>}
        </Section>
      )}
    </>
  );
}
