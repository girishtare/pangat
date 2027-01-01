"use client";

import { useState, useTransition, type ReactNode } from "react";
import { formatRupees as rs } from "@/lib/expenses";
import { addsUp, canChange, MAX_FRIEND_TITLE, mid, type SumLine } from "@/lib/friends";
import { advanceFrom, askOf, balances, chatLink, draftShares, keptChanges, paidOf, perHead, shareProblem, shareSummary, allOne, splitName, whoPaysWhom, wholeRupees, type SharedBook, type SharedExpense, type Transfer } from "@/lib/sharedExpenses";
import { dayMonth, shortDay, shortTime } from "@/lib/when";
import { box, danger, field, fieldLabel, H1, H2, outline, primary, Problem, quiet, small } from "../../../friends/kit";
import { ACCEPT, billFileProblem, sendBill } from "../../../host/e/[slug]/expenses/BillBox";
import { answerPaid, friendBillDone, friendBillStart, markPaid, removeFriendExpense, saveFriendExpense, saveMyUpi, undoPaid, type Result } from "./actions";

interface Props {
  slug: string;
  eventName: string;
  host: { name: string; phone: string | null };
  /** Already trimmed on the server (forFriend). */
  book: SharedBook;
  /** This family in the book; null: not sharing. */
  me: string | null;
  /** Advances are still coming in; settling up hasn't opened. */
  advances: boolean;
  canAdd: boolean;
}

interface Payment extends Transfer {
  kind: "settle" | "advance";
}
type Screen = { is: "home" } | { is: "expense"; id: string } | { is: "remove"; id: string } | { is: "form"; id: string | null } | { is: "pay"; to: string; kind: Payment["kind"] };
type Tab = "first" | "expenses" | "changes";

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const owes = "font-semibold text-haldi-deep";
const gets = "font-semibold text-kumkum";
const row = "flex items-center justify-between gap-3";

export default function FriendCosts(props: Props) {
  const { slug, book, me, host, advances } = props;
  const [screen, setScreen] = useState<Screen>({ is: "home" });
  const [tab, setTab] = useState<Tab>("first");
  const [say, setSay] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const go = (s: Screen) => {
    setError(null);
    setSay(null);
    setScreen(s);
    window.scrollTo(0, 0);
  };
  const run = (work: () => Promise<Result>, done?: (id?: string) => void | Promise<void>) => {
    setError(null);
    setSay(null);
    start(async () => {
      const r = await work().catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
      if (r.ok) await done?.(r.id);
      else setError(r.error);
    });
  };
  const finish = (text: string, to: Tab = tab) => (go({ is: "home" }), setTab(to), setSay(text));

  const person = (id: string) => book.people.find((p) => p.id === id);
  const name = (id: string) => (id === me ? `${person(id)?.name} (you)` : (person(id)?.name ?? "Someone"));
  const ui = { ...props, busy, error, run, go, finish, name };
  const back = (
    <button type="button" className={quiet} onClick={() => go({ is: "home" })}>
      ‹ Back
    </button>
  );

  const expense = "id" in screen && screen.id ? book.expenses.find((e) => e.id === screen.id) : undefined;
  if (screen.is === "form" && (screen.id === null || expense)) return <Form {...ui} back={back} expense={expense} />;
  if (screen.is === "expense" && expense) return <Detail {...ui} back={back} expense={expense} />;
  if (screen.is === "remove" && expense) {
    return (
      <>
        <h1 className={H1}>Remove {expense.title}?</h1>
        <p>{rs(expense.amount)} comes off, and everyone’s balances change. The Changes list will say that you removed it.</p>
        {error && <Problem>{error}</Problem>}
        <button type="button" disabled={busy} className={danger} onClick={() => run(() => removeFriendExpense(slug, expense.id, expense.version), () => finish(`${expense.title} removed.`, "expenses"))}>
          Remove it
        </button>
        <button type="button" className={outline} onClick={() => go({ is: "expense", id: expense.id })}>
          Keep it
        </button>
      </>
    );
  }

  const b = balances(book);
  const mine = me ? b.get(me) : undefined;
  const ask = book.ask;
  const self = me ? person(me) : undefined;
  const hostPerson = book.people.find((p) => p.host);
  const asked = ask && self ? askOf(ask, self) : 0;
  const sent = me ? advanceFrom(book, me) : 0;
  const toPay: Payment[] = advances
    ? asked > sent && hostPerson && me ? [{ from: me, to: hostPerson.id, amount: asked - sent, kind: "advance" }] : []
    : whoPaysWhom(b).filter((t) => t.from === me).map((t) => ({ ...t, kind: "settle" }));
  const waiting = book.claims.filter((c) => c.from === me);
  const unpaid = toPay.filter((t) => !waiting.some((c) => c.to === t.to && c.kind === t.kind));

  if (screen.is === "pay") {
    const t = toPay.find((x) => x.to === screen.to && x.kind === screen.kind);
    const claim = waiting.find((c) => c.to === screen.to && c.kind === screen.kind);
    const to = person(screen.to)?.name ?? "";
    if (claim) {
      return (
        <>
          <h1 className={H1}>Waiting for {mid(to)}</h1>
          <p>
            You marked {rs(claim.amount)} as paid. {to} checks that it arrived, then everyone’s balances change.
          </p>
          {error && <Problem>{error}</Problem>}
          <button type="button" disabled={busy} className={outline} onClick={() => run(() => undoPaid(slug, claim.id))}>
            I haven’t paid yet, undo
          </button>
          <button type="button" className={`${quiet} !self-center`} onClick={() => go({ is: "home" })}>
            See all the costs
          </button>
        </>
      );
    }
    if (t) return <Pay {...ui} back={back} t={t} to={to} upi={person(t.to)?.upi ?? null} />;
  }

  const received = book.claims.filter((c) => c.to === me);
  return (
    <>
      <section className="flex flex-col gap-3.5 rounded-[1.25rem] bg-kumkum-soft px-4 py-[18px]">
        <div>
          <h1 className={H1}>
            {!mine
              ? "What it cost"
              : advances
                ? asked > sent ? `Please send ${mid(host.name)} ${rs(asked - sent)}` : sent ? `You’ve sent ${rs(sent)}` : "Nothing to send yet"
                : mine.balance < 0 ? `You owe ${rs(-mine.balance)}` : mine.balance > 0 ? `You get back ${rs(mine.balance)}` : "You’re all square"}
          </h1>
          <p className="mt-1.5">
            {!mine
              ? `You’re not sharing these costs, so you can look but not add. Ask ${mid(host.name)} to add you if that’s wrong.`
              : advances
                ? asked > sent
                  ? [ask!.by || ask!.why ? `${[ask!.by && `By ${dayMonth(ask!.by)}`, ask!.why].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}.` : "", ask!.mode === "person" && !book.one ? `${rs(ask!.rate ?? 0)} a person, and there ${self!.size === 1 ? "is 1" : `are ${self!.size}`} of you.` : ""].filter(Boolean).join(" ")
                  : "Settling up starts after the event."
                : `${mine.balance + mine.share >= 0 ? `You’ve paid ${rs(mine.balance + mine.share)}` : `You’ve been sent ${rs(-mine.balance - mine.share)}`}. Your share is ${rs(mine.share)}.`}
          </p>
        </div>
        {unpaid.map((t) => (
          <button key={t.to} type="button" className={primary} onClick={() => go({ is: "pay", to: t.to, kind: t.kind })}>
            Pay {person(t.to)?.name}
            {unpaid.length > 1 && ` ${rs(t.amount)}`}
          </button>
        ))}
        {props.canAdd && self?.sharing && (
          <button type="button" className={unpaid.length ? outline : primary} onClick={() => go({ is: "form", id: null })}>
            + Add what you paid
          </button>
        )}
      </section>

      {error && <Problem>{error}</Problem>}
      {say && (
        <p role="status" className="rounded-[14px] bg-leaf-soft px-4 py-3 font-semibold text-leaf">
          {say}
        </p>
      )}

      {received.map((c) => (
        <section key={c.id} className="flex flex-col gap-3 rounded-[1.25rem] bg-haldi-soft p-4">
          <p className="wrap-names font-semibold">
            {person(c.from)?.name} marked {rs(c.amount)} as paid. Did it arrive?
          </p>
          <button type="button" disabled={busy} className={primary} onClick={() => run(() => answerPaid(slug, c.id, true), () => setSay(`${rs(c.amount)} from ${person(c.from)?.name} arrived.`))}>
            Yes, it did
          </button>
          <button type="button" disabled={busy} className={outline} onClick={() => run(() => answerPaid(slug, c.id, false), () => setSay(`${person(c.from)?.name} will see that it hasn’t arrived yet.`))}>
            Not yet
          </button>
        </section>
      ))}
      {waiting.map((c) => (
        <section key={c.id} className={`${box} flex flex-col items-start`}>
          <p>
            You marked {rs(c.amount)} as paid. {person(c.to)?.name} checks that it arrived, then everyone’s balances change.
          </p>
          <button type="button" disabled={busy} className={quiet} onClick={() => run(() => undoPaid(slug, c.id), () => setSay("Taken back. It still says you have to pay."))}>
            I haven’t paid yet, undo
          </button>
        </section>
      ))}
      {mine && !advances && (mine.balance > 0 || self?.upi) && <Upi {...ui} saved={self?.upi ?? null} />}

      <div role="group" aria-label="Show" className="grid grid-cols-3 gap-1 rounded-[14px] bg-paper-deep p-1">
        {(
          [
            ["first", advances ? "Advances" : "Balances"],
            ["expenses", "Expenses"],
            ["changes", "Changes"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`min-h-[2.875rem] cursor-pointer rounded-[10px] px-1 text-base font-semibold ${tab === key ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.14)]" : "text-ink-soft hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "first" && (advances ? <Advances {...ui} /> : <Balances {...ui} />)}
      {tab === "expenses" && <Expenses {...ui} />}
      {tab === "changes" && (
        <>
          <section className={`${box} !py-1.5`}>
            {book.changes.length === 0 && <p className="py-3">Nothing yet.</p>}
            <ul className="divide-y divide-line">
              {book.changes.map((c) => (
                <li key={c.id} className="wrap-names py-3">
                  {c.by ?? host.name} {c.what}
                  <span className={`block ${small}`}>
                    {shortDay(c.at)}, {shortTime(c.at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <p className={small}>Every change is listed here, so nothing moves without everyone seeing it.</p>
        </>
      )}
      <p className={small}>Everyone who can see this event sees this page.</p>
    </>
  );
}

type Ui = Props & {
  busy: boolean;
  error: string | null;
  run: (work: () => Promise<Result>, done?: (id?: string) => void | Promise<void>) => void;
  go: (s: Screen) => void;
  finish: (text: string, to?: Tab) => void;
  name: (id: string) => string;
};

function Balances({ book, name }: Ui) {
  const [open, setOpen] = useState<string | null>(null);
  const b = balances(book);
  const rows = book.people.filter((p) => p.sharing || (p.out && (b.get(p.id)!.share || b.get(p.id)!.put)));
  const moves = whoPaysWhom(b);
  const line = (l: SumLine, i: number) => (
    <div key={i} className={`${row} py-2`}>
      <dt className="wrap-names min-w-0">
        {l.title}
        <span className={`block ${small}`}>{l.how}</span>
      </dt>
      <dd className="whitespace-nowrap font-semibold tabular-nums">{rs(l.amount)}</dd>
    </div>
  );
  return (
    <>
      <section className={`${box} !pb-1.5`}>
        <h2 className={H2}>Everyone</h2>
        <p className={small}>Tap a {book.one ? "name" : "family"} to see how it adds up.</p>
        <ul className="mt-1.5 divide-y divide-line">
          {rows.map((p) => {
            const x = b.get(p.id)!;
            const put = x.balance + x.share;
            const sum = open === p.id ? addsUp(book, p.id) : null;
            return (
              <li key={p.id}>
                <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} className={`${row} min-h-16 w-full cursor-pointer py-2.5 text-left`}>
                  <span className="min-w-0">
                    <strong className="wrap-names block font-semibold">{name(p.id)}</strong>
                    <span className={`block ${small}`}>
                      {put < 0 ? `Holds ${rs(-put)}` : `Paid ${rs(put)}`} · <span className="whitespace-nowrap">share {rs(x.share)}</span>
                    </span>
                  </span>
                  <span className={`shrink-0 whitespace-nowrap tabular-nums ${x.balance < 0 ? owes : x.balance > 0 ? gets : "text-ink-soft"}`}>{x.balance < 0 ? `owes ${rs(-x.balance)}` : x.balance > 0 ? `gets back ${rs(x.balance)}` : "all square"}</span>
                </button>
                {sum && (
                  <div className="mb-3 rounded-[14px] bg-paper px-3.5 py-1.5">
                    <h3 className="pt-1.5 font-semibold">Share {rs(x.share)}</h3>
                    {sum.shares.length ? <dl className="divide-y divide-line">{sum.shares.map(line)}</dl> : <p className={`pb-1.5 ${small}`}>Not in anything that’s been paid.</p>}
                    {sum.moved.length > 0 && (
                      <>
                        <h3 className="pt-2.5 font-semibold">
                          {rs(x.paid)} of bills paid, and money sent
                        </h3>
                        <dl className="divide-y divide-line">{sum.moved.map(line)}</dl>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className={box}>
        <h2 className={H2}>Who pays whom</h2>
        {moves.length ? (
          <ul className="mt-1 divide-y divide-line">
            {moves.map((m) => (
              <li key={m.from + m.to} className={`${row} py-2.5`}>
                <span className="wrap-names min-w-0">
                  {name(m.from)} pays {name(m.to)}
                </span>
                <strong className="whitespace-nowrap font-semibold tabular-nums">{rs(m.amount)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1">Nobody owes anybody.</p>
        )}
      </section>
    </>
  );
}

function Advances({ book, name }: Ui) {
  const ask = book.ask!;
  const rows = book.people.filter((p) => !p.host && p.sharing && (askOf(ask, p) || advanceFrom(book, p.id)));
  const total = rows.reduce((n, p) => n + askOf(ask, p), 0);
  const got = rows.reduce((n, p) => n + advanceFrom(book, p.id), 0);
  return (
    <>
      <section className={`${box} !pb-1.5`}>
        <h2 className={H2}>Who has sent it</h2>
        <p>
          {rs(got)} of {rs(total)} is in.
        </p>
        <ul className="mt-1.5 divide-y divide-line">
          {rows.map((p) => {
            const mine = advanceFrom(book, p.id);
            const left = askOf(ask, p) - mine;
            return (
              <li key={p.id} className={`${row} min-h-14 py-2.5`}>
                <span className="wrap-names min-w-0">
                  <strong className="font-semibold">{name(p.id)}</strong> {!book.one && <span className={`whitespace-nowrap ${small}`}>{many(p.size, "person", "people")}</span>}
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  {mine > 0 && <span className={`block ${gets}`}>{rs(mine)} in</span>}
                  {left > 0 && <span className={`block ${owes}`}>{rs(left)} to come</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <p className={small}>It counts towards your share of the final cost. Anything over comes back to you.</p>
    </>
  );
}

const addedOn = (e: SharedExpense) => dayMonth(e.payments.map((p) => p.paidOn).sort()[0] ?? new Date(Date.parse(e.createdAt) + 330 * 60_000).toISOString().slice(0, 10));

function Expenses({ book, me, go }: Ui) {
  const list = [...book.expenses].reverse();
  const payers = (e: SharedExpense) => [...new Set(e.payments.map((p) => p.by))].map((id) => (id === me ? "You" : (book.people.find((p) => p.id === id)?.name ?? "Someone")));
  return (
    <>
      <p>
        {rs(list.reduce((n, e) => n + e.amount, 0))} in all, {many(list.length, "expense", "expenses")}
      </p>
      {list.length > 0 && (
        <section className={`${box} !py-1.5`}>
          <ul className="divide-y divide-line">
            {list.map((e) => {
              const mine = e.shares.find((s) => s.person === me);
              const by = payers(e);
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => go({ is: "expense", id: e.id })} className={`${row} min-h-16 w-full cursor-pointer py-2.5 text-left`}>
                    <span className="min-w-0">
                      <strong className="wrap-names block font-semibold text-kumkum underline underline-offset-[3px]">{e.title}</strong>
                      <span className={`wrap-names block ${small}`}>
                        {by.length ? `${by.join(", ")} paid` : "Not paid yet"} · {addedOn(e)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <strong className="block font-semibold">{rs(e.amount)}</strong>
                      <span className={`block ${small}`}>{e.split === "none" ? "Not split" : mine ? `Your share ${rs(mine.share)}` : "You’re not in this one"}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

const HOW: Record<SharedExpense["split"], string> = {
  size: "Split equally per person",
  equal: "Split equally per family",
  veg: "Split by how many eat non-veg",
  exact: "Split into set amounts.",
  none: "Not split: whoever paid keeps this cost.",
};

function Detail({ slug, eventName, host, book, me, canAdd, name, go, back, expense: e }: Ui & { back: ReactNode; expense: SharedExpense }) {
  const who = (id: string) => (id === me ? "You" : (book.people.find((p) => p.id === id)?.name ?? "Someone"));
  const left = e.amount - paidOf(e);
  const adder = e.addedBy ? who(e.addedBy) : host.name;
  const full = e.payments.length === 1 && !left;
  const per = perHead(e.split, e.amount, e.shares);
  const set = e.shares.filter((s) => s.set).length;
  return (
    <>
      {back}
      <div>
        <h1 className={H1}>{e.title}</h1>
        <p className="mt-1 text-[1.375rem] font-semibold tabular-nums">{rs(e.amount)}</p>
      </div>
      <p className="wrap-names">
        {full
          ? `${who(e.payments[0].by)} paid on ${dayMonth(e.payments[0].paidOn)}. `
          : e.payments.map((p) => `${who(p.by)} paid ${rs(p.amount)} on ${dayMonth(p.paidOn)}. `).join("")}
        {left > 0 && `${rs(left)} is still to be paid. `}
        {book.one && e.split === "size" && allOne(e) ? "Split equally" : HOW[e.split]}
        {per && !set && `, ${per.each} each.`}
        {e.split !== "exact" && e.split !== "none" && (!per || set > 0) && "."}
        {set > 0 && ` ${host.name} changed ${set === 1 ? "one share" : `${set} shares`}.`}
        {per && set > 0 && ` ${shareSummary(e.split, e.amount, e.shares)}`}
      </p>
      {e.shares.length > 0 && (
        <section className={`${box} !py-1.5`}>
          <ul className="divide-y divide-line">
            {e.shares.map((s) => (
              <li key={s.person} className={`${row} py-2.5`}>
                <span className="wrap-names min-w-0">
                  <strong className="font-semibold">{name(s.person)}</strong> {e.split === "size" && !(book.one && s.weight === 1) && <span className={`whitespace-nowrap ${small}`}>{many(s.weight, "person", "people")}</span>}
                  {e.split === "veg" && <span className={`whitespace-nowrap ${small}`}>{s.weight} non-veg</span>}
                  {s.set && <span className="block text-[0.9375rem] font-semibold text-haldi-deep">Set by {mid(host.name)}</span>}
                </span>
                <strong className="whitespace-nowrap font-semibold tabular-nums">{rs(s.share)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {e.billPath && (
        <a href={`/e/${slug}/costs/bill?id=${e.id}`} target="_blank" rel="noopener noreferrer" className={outline}>
          See the bill
        </a>
      )}
      <p className={small}>Added by {mid(adder === "You" ? "you" : adder)}</p>
      {canAdd && canChange(e, me) ? (
        <>
          <button type="button" className={outline} onClick={() => go({ is: "form", id: e.id })}>
            Change it
          </button>
          <button type="button" className={`${quiet} !self-center !text-danger`} onClick={() => go({ is: "remove", id: e.id })}>
            Remove it
          </button>
        </>
      ) : (
        <>
          <p>
            {e.addedBy === me && canAdd
              ? `Only ${mid(host.name)} can change this, because ${mid(host.name)} has changed how it was paid or split.`
              : `${canAdd ? "You can change only what you added. " : ""}${host.name}, the organiser, can change everything.`}
          </p>
          <a href={chatLink(host.phone, `Hi ${host.name}, about ${e.title} (${rs(e.amount)}) for ${eventName}: `)} target="_blank" rel="noopener noreferrer" className={outline}>
            Ask {mid(host.name)} on WhatsApp
          </a>
        </>
      )}
    </>
  );
}

function Form({ slug, book, me, host, busy, error, run, finish, name, back, expense }: Ui & { back: ReactNode; expense?: SharedExpense }) {
  // Everyone sharing now, and anyone already in this one.
  const people = book.people.filter((p) => p.sharing || expense?.shares.some((s) => s.person === p.id));
  const [title, setTitle] = useState(expense?.title ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount / 100) : "");
  const [split, setSplit] = useState<string>(expense?.split ?? "size");
  const [out, setOut] = useState<string[]>(expense ? people.filter((p) => !expense.shares.some((s) => s.person === p.id)).map((p) => p.id) : []);
  const [bill, setBill] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Saved, but the bill didn't go through: trying again must not add it twice.
  const [savedAs, setSavedAs] = useState<string | null>(null);

  const who = people.filter((p) => !out.includes(p.id)).map((p) => p.id);
  const paise = wholeRupees(amount);
  // What the host changed on it stays: only the host can change that.
  const kept = keptChanges(split, expense);
  const shares = draftShares({ split, who, ...kept, exact: {} }, paise ?? 0, book.people);
  const wrong = paise && who.length ? shareProblem(split as "size" | "equal", paise, shares) : null;
  const isSet = (id: string) => !!expense?.shares.some((s) => s.person === id && s.set);
  const anySet = !!expense?.shares.some((s) => s.set);
  const saved = `${title.trim()} ${expense ? "saved" : "added"}. Everyone can see it.`;

  const attach = async (id: string) => {
    if (!bill) return finish(saved, "expenses");
    const r = await sendBill(bill, (size, type) => friendBillStart(slug, id, size, type), (path) => friendBillDone(slug, id, path)).catch(() => ({ ok: false, text: "The bill didn’t upload. Check your connection and try again." }));
    if (r.ok) return finish(saved, "expenses");
    setSavedAs(id);
    setProblem(`${title.trim()} is saved, but not the photo. ${r.text}`);
  };
  const save = () => {
    setProblem(null);
    if (savedAs) return run(async () => ({ ok: true, id: savedAs }), (id) => attach(id!));
    if (!title.trim()) return setProblem("Say what it was for.");
    if (!paise) return setProblem("Type the amount in rupees.");
    if (!who.length) return setProblem("Tick at least one name.");
    if (wrong) return setProblem(`${wrong} Ask ${mid(host.name)}, who set some of the shares.`);
    run(() => saveFriendExpense(slug, { id: expense?.id ?? null, version: expense?.version ?? 0, title, amount, split, who }), (id) => attach(id!));
  };

  return (
    <>
      {back}
      <h1 className={H1}>{expense ? "Change this expense" : "What did you pay for?"}</h1>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset disabled={!!savedAs} className="flex min-w-0 flex-col gap-4" onChange={() => setProblem(null)}>
          <label>
            <span className={fieldLabel}>What was it?</span>
            <input className={field} value={title} maxLength={MAX_FRIEND_TITLE} placeholder="e.g. Taxi to the jetty" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            <span className={fieldLabel}>How much did you pay? (₹)</span>
            <input className={field} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <fieldset className="min-w-0">
            <legend className={fieldLabel}>Who shares it?</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["size", splitName("size", book.one && allOne(expense))],
                  ["equal", "Equally per family"],
                ] as const
              ).filter(([key]) => key !== "equal" || !book.one || expense?.split === "equal").map(([key, label]) => (
                <label key={key} className="choice choice-check min-h-[3.125rem] text-base">
                  <input type="radio" name="split" checked={split === key} disabled={anySet && split !== key} onChange={() => setSplit(key)} />
                  {label}
                </label>
              ))}
            </div>
            <div className="mt-3 divide-y divide-line overflow-clip rounded-[14px] border border-line bg-card">
              {people.map((p) => {
                const at = who.indexOf(p.id);
                const size = kept.heads[p.id] && split === "size" ? kept.heads[p.id] : p.size;
                return (
                  <label key={p.id} className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2">
                    <input type="checkbox" className="h-6 w-6 shrink-0 accent-kumkum" checked={at >= 0} disabled={isSet(p.id)} onChange={() => setOut(at >= 0 ? [...out, p.id] : out.filter((x) => x !== p.id))} />
                    <span className="wrap-names min-w-0 flex-1">
                      <strong className="font-semibold">{name(p.id)}</strong> {!(book.one && size === 1) && <span className={`whitespace-nowrap ${small}`}>{many(size, "person", "people")}</span>}
                      {isSet(p.id) && <span className="block text-[0.9375rem] font-semibold text-haldi-deep">Set by {mid(host.name)}</span>}
                    </span>
                    <strong className="whitespace-nowrap font-semibold tabular-nums">{at >= 0 && paise ? rs(shares[at].share) : ""}</strong>
                  </label>
                );
              })}
            </div>
            {!!paise && who.length > 0 && !wrong && (
              <p role="status" className="mt-3 font-semibold text-kumkum">
                {shareSummary(split as "size" | "equal", paise, shares)}
              </p>
            )}
          </fieldset>
        </fieldset>
        <label className={`${quiet} relative rounded focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-haldi-deep`}>
          <input
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const wrong = billFileProblem(f);
              setProblem(wrong);
              if (!wrong) setBill(f);
            }}
          />
          <span className="[overflow-wrap:anywhere]">{bill ? `${bill.name} (tap to choose another)` : expense?.billPath ? "+ Replace the photo of the bill" : "+ Photo of the bill"}</span>
        </label>
        {(problem ?? error) && <Problem>{problem ?? error}</Problem>}
        <button type="submit" disabled={busy} className={primary}>
          {busy ? "Saving…" : savedAs ? "Try the photo again" : expense ? "Save changes" : "Add it"}
        </button>
        {savedAs ? (
          <button type="button" className={`${quiet} !self-center`} onClick={() => finish(saved, "expenses")}>
            Leave the photo out
          </button>
        ) : (
          <p className={small}>It counts straight away, and everyone sees that you {expense ? "changed" : "added"} it. {book.one ? "Should" : "Is a number of people wrong, or should"} someone pay more or less? Ask {mid(host.name)}, who can change it.</p>
        )}
      </form>
    </>
  );
}

function Pay({ slug, eventName, host, busy, error, run, back, t, to, upi }: Ui & { back: ReactNode; t: Payment; to: string; upi: string | null }) {
  const [copied, setCopied] = useState(false);
  const paid = (method: "upi" | "cash") => run(() => markPaid(slug, { to: t.to, amount: t.amount, kind: t.kind, method }));
  return (
    <>
      {back}
      <h1 className={H1}>
        Pay {mid(to)} {rs(t.amount)}
      </h1>
      <section className={`${box} flex flex-col gap-3`}>
        {upi ? (
          <>
            <div>
              <p className={small}>{to}’s UPI ID</p>
              <p className="text-[1.25rem] font-semibold [overflow-wrap:anywhere]">{upi}</p>
            </div>
            <button type="button" className={outline} onClick={() => navigator.clipboard.writeText(upi).then(() => setCopied(true), () => {})}>
              {copied ? "Copied" : "Copy UPI ID"}
            </button>
          </>
        ) : (
          <>
            <p>{to} hasn’t added a UPI ID here. Ask them how they’d like to be paid.</p>
            <a href={chatLink(to === host.name ? host.phone : null, `Hi ${to}, I owe you ${rs(t.amount)} for ${eventName}. What’s your UPI ID?`)} target="_blank" rel="noopener noreferrer" className={outline}>
              Ask {mid(to)} on WhatsApp
            </a>
          </>
        )}
      </section>
      <p className="font-semibold">Once you’ve paid:</p>
      {error && <Problem>{error}</Problem>}
      <button type="button" disabled={busy} className={primary} onClick={() => paid("upi")}>
        I’ve paid by UPI
      </button>
      <button type="button" disabled={busy} className={outline} onClick={() => paid("cash")}>
        I’ve paid in cash
      </button>
      <p className={small}>Pangat never holds your money. You pay each other directly.</p>
    </>
  );
}

function Upi({ slug, busy, run, saved }: Ui & { saved: string | null }) {
  const [upi, setUpi] = useState(saved ?? "");
  const [done, setDone] = useState(false);
  return (
    <form
      className={`${box} flex flex-col gap-2.5`}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveMyUpi(slug, upi), () => setDone(true));
      }}
    >
      <label>
        <span className={fieldLabel}>Your UPI ID</span>
        <input className={field} value={upi} maxLength={100} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="name@bank" onChange={(e) => (setUpi(e.target.value), setDone(false))} />
      </label>
      <p className={small}>Only shown to someone who owes you.</p>
      {(upi.trim() !== (saved ?? "") || done) && (
        <button type="submit" disabled={busy || done} className={outline}>
          {done ? "Saved" : "Save"}
        </button>
      )}
    </form>
  );
}
