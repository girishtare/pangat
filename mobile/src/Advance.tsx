import { useState, type FormEvent } from "react";
import { askKey } from "@lib/appCostForms";
import type { AppHostEvent } from "@lib/appApi";
import { formatRupees as rs, rupeesInput } from "@lib/expenses";
import { nameIn } from "@lib/friends";
import { advanceFrom, askMessage, askOf, wholeRupees, type AskMode, type SharedBook } from "@lib/sharedExpenses";
import { todayIst } from "@lib/todo";
import { useSaving } from "./api";
import type { FormPage } from "./Reply";
import { Box, Chips, Clash, Head, many, Section } from "./ui";

// Advances: asking for money before the event, and noting what came in.

type Props = FormPage & { e: AppHostEvent };
type Shared = Extract<NonNullable<AppHostEvent["costs"]>, { is: "shared" }>;
const MODES: [AskMode, string][] = [["person", "Per person"], ["family", "Per family"], ["own", "Different amounts"]];

export function AskAdvance(page: Props) {
  const [from, setFrom] = useState(() => ({ book: (page.e.costs as Shared).book, turn: 0 }));
  return <AskFields key={from.turn} {...page} start={from.book} restart={(book) => setFrom({ book, turn: from.turn + 1 })} />;
}

function AskFields({ e, start, back, put, done, restart }: Props & { start: SharedBook; restart: (book: SharedBook) => void }) {
  // As it was when this opened; `seen` goes along, so a newer request isn't replaced unseen.
  const [book, setBook] = useState(start);
  const ask = start.ask;
  const host = book.people.find((p) => p.host)!;
  const others = book.people.filter((p) => p.sharing && !p.host);
  const [mode, setMode] = useState<AskMode>(ask?.mode ?? "person");
  const [rate, setRate] = useState(rupeesInput(ask?.rate ?? null));
  const [by, setBy] = useState(ask?.by ?? "");
  const [why, setWhy] = useState(ask?.why ?? "");
  const [upi, setUpi] = useState(ask?.upi ?? "");
  const [ids, setIds] = useState(() => others.filter((p) => !ask || p.asked).map((p) => p.id));
  const [own, setOwn] = useState<Record<string, string>>(() => Object.fromEntries(others.map((p) => [p.id, rupeesInput(p.askOwn)])));
  const [theirs, setTheirs] = useState<SharedBook | null>(null);
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const edit = <T,>(f: (v: T) => void) => (v: T) => (setError(null), f(v));

  const amountOf = (p: (typeof others)[number]) => askOf({ mode, rate: wholeRupees(rate), by: null, why: null, upi: null }, { size: p.size, asked: ids.includes(p.id), askOwn: wholeRupees(own[p.id]) });
  const asked = others.filter((p) => amountOf(p) > 0);
  const shared = book.expenses.reduce((s, x) => s + (x.split === "none" ? 0 : x.amount), 0);
  const heads = book.people.reduce((s, p) => s + (p.sharing ? p.size : 0), 0);
  const first = asked[0] ?? others[0];

  const save = async (over: SharedBook) => {
    setTheirs(null);
    const r = await send({ do: "ask", seen: askKey(over.ask, over.people), ask: { mode, rate, by, why, upi, people: ids.map((id) => ({ id, amount: own[id] ?? "" })) } });
    if (r.ok) return done(r.event, "Saved. Nothing has been sent yet: tap Ask beside each family.");
    if (!r.changed || r.event?.as !== "host" || r.event.costs?.is !== "shared") return;
    setBook(r.event.costs.book);
    setTheirs(r.event.costs.book);
  };

  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), save(book))}>
      <Head title={ask ? "Change the advance" : "Ask for an advance"} back={back} />
      <main>
        <Section title="How much?">
          <Chips label="How much?" items={MODES} current={mode} pick={edit(setMode)} />
        </Section>
        {mode !== "own" && (
          <Box label={mode === "family" ? "Amount per family (₹)" : "Amount per person (₹)"}>
            <input className="field" name="rate" inputMode="numeric" autoComplete="off" value={rate} onChange={(x) => edit(setRate)(x.target.value)} />
          </Box>
        )}
        <Box label="Needed by">
          <input className="field" name="by" type="date" value={by} onChange={(x) => edit(setBy)(x.target.value)} />
        </Box>
        {shared > 0 && (
          <p className="small soft">
            Costs entered so far come to {rs(shared)}, about {rs(Math.round(shared / heads / 100) * 100)} a person.
          </p>
        )}
        <Section title="Who to ask">
          <div className="card">
            {others.map((p) => {
              const on = ids.includes(p.id);
              return (
                <div key={p.id} className="row sharer">
                  <label className="tick">
                    <input type="checkbox" checked={on} onChange={() => edit(setIds)(on ? ids.filter((i) => i !== p.id) : [...ids, p.id])} />
                    <span className="grow">
                      {p.name}
                      <span className="small soft" style={{ display: "block" }}>{many(p.size, "person", "people")}</span>
                    </span>
                  </label>
                  {mode === "own" && on ? (
                    <input className="field pays" inputMode="numeric" aria-label={`Advance from ${p.name}, in rupees`} placeholder="₹0" value={own[p.id] ?? ""} onChange={(x) => edit(setOwn)({ ...own, [p.id]: x.target.value })} />
                  ) : on ? (
                    <b className="num">{rs(amountOf(p))}</b>
                  ) : (
                    <span className="small soft">Not asked</span>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
        <Box label="What’s it for? (optional)" hint="For example: to book the homestay">
          <input className="field" name="why" maxLength={80} autoComplete="off" autoCapitalize="none" value={why} onChange={(x) => edit(setWhy)(x.target.value)} />
        </Box>
        <Box label="Your UPI ID (optional)">
          <input className="field" name="upi" maxLength={100} inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} value={upi} onChange={(x) => edit(setUpi)(x.target.value)} />
        </Box>
        {first && amountOf(first) > 0 && (
          <div className="quote">
            <b className="small">The WhatsApp message</b>
            <p>{askMessage({ name: first.name, amount: amountOf(first), host: nameIn(book, host.id), event: e.name, ask: { by: by || null, why, upi: upi.trim() || null } })}</p>
          </div>
        )}
        <p className="small soft">You aren’t in the list: the bills you pay count as your part.</p>
      </main>
      <div className="foot">
        {error ? <p className="error" role="alert">{error}</p> : <p className="sumline" role="status">{rs(asked.reduce((s, p) => s + amountOf(p), 0))} from {many(asked.length, "family", "families")}</p>}
        {theirs ? (
          <Clash busy={busy} theirs={() => restart(theirs)} mine={() => save(theirs)} />
        ) : (
          <button className="btn" disabled={busy}>
            {busy ? "Saving" : "Save"}
          </button>
        )}
      </div>
    </form>
  );
}

/** An advance has come in, all of it or part. */
export function Got({ e, id, back, put, done }: Props & { id: string }) {
  const { book } = e.costs as Shared;
  const person = book.people.find((p) => p.id === id);
  const had = advanceFrom(book, id);
  const [amount, setAmount] = useState(() => rupeesInput(Math.max(0, person && book.ask ? askOf(book.ask, person) - had : 0) || null));
  const [paidOn, setPaidOn] = useState(todayIst());
  const [method, setMethod] = useState("upi");
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const name = person?.name ?? "them";
  const save = async () => {
    const r = await send({ do: "advance", person: id, amount, paidOn, method, had });
    if (r.ok) done(r.event, `${rs(wholeRupees(amount) ?? 0)} from ${name} is in.`);
  };
  const undo = async () => {
    const r = await send({ do: "advance-undo", person: id, had });
    if (r.ok) done(r.event, `${name}’s advance taken back off.`);
  };
  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), save())}>
      <Head title={`Advance from ${name}`} back={back} />
      <main>
        <Box label="Amount that came in (₹)" hint="If they sent a different amount, change it here.">
          <input className="field" name="amount" inputMode="numeric" autoComplete="off" value={amount} onChange={(x) => (setError(null), setAmount(x.target.value))} />
        </Box>
        <Box label="Date">
          <input className="field" type="date" value={paidOn} onChange={(x) => (setError(null), setPaidOn(x.target.value))} />
        </Box>
        <Section title="How">
          <Chips label="How" items={[["upi", "UPI"], ["cash", "Cash"], ["bank", "Bank"], ["cheque", "Cheque"]]} current={method} pick={setMethod} />
        </Section>
        {had > 0 && (
          <div>
            <p>{rs(had)} has already come in.</p>
            <button type="button" className="btn text start" disabled={busy} onClick={undo}>
              Take it back off
            </button>
          </div>
        )}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy || !person}>
          {busy ? "Saving" : "It’s in"}
        </button>
      </div>
    </form>
  );
}
