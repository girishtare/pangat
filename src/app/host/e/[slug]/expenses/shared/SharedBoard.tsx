"use client";

import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, Plus, Users } from "lucide-react";
import { formatRupees as rs } from "@/lib/expenses";
import {
  advanceFrom,
  askMessage,
  askOf,
  balances,
  chatLink,
  collecting,
  dueOf,
  isCollecting,
  paidOf,
  settleMessage,
  splitShort,
  squareMessage,
  whoPaysWhom,
  type Balance,
  type Family,
  type Person,
  type SharedExpense,
} from "@/lib/sharedExpenses";
import { dayMonth, shortDay, shortTime } from "@/lib/when";
import { answerClaimAction, askSentAction, markPaidAction, saveHostUpiAction, seenAction, settleNowAction, undoAdvanceAction, undoPaidAction } from "../sharedActions";
import AskDialog from "./AskDialog";
import { ChatButton, many, useRun, type Page } from "./bits";
import ExpenseDialog, { type FamilyDays } from "./ExpenseDialog";
import GotDialog from "./GotDialog";
import OutDialog from "./OutDialog";
import WhoDialog from "./WhoDialog";

type Dialog = { is: "who" } | { is: "expense"; expense?: SharedExpense } | { is: "ask" } | { is: "got"; person: Person } | { is: "out"; person: Person };

const H2 = "font-display text-[1.3125rem] leading-snug text-ink";
const good = "font-semibold text-leaf";
const owing = "font-semibold text-haldi-deep";

/** Expenses: what it cost and, when the host splits it, advances and who owes whom. Design: 31 Dec, rows 1 to 5. */
export default function SharedBoard({
  families,
  functions,
  familyDays,
  lastDay,
  friendsSee,
  ...page
}: Page & { friendsSee: boolean; families: Family[]; functions: { id: string; name: string }[]; familyDays: FamilyDays; lastDay: string | null }) {
  const { slug, book, eventName, today } = page;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { error, busy, run } = useRun();

  // What friends added since the last visit stays marked New while this page is open.
  const [seenAt] = useState(book.seenAt);
  const isNew = (e: SharedExpense) => e.addedBy !== null && (!seenAt || e.createdAt > seenAt);
  const anyNew = book.expenses.some(isNew);
  const noted = useRef(false);
  useEffect(() => {
    if (!anyNew || noted.current) return;
    noted.current = true;
    seenAction(slug).catch(() => {});
  }, [anyNew, slug]);

  const open = (d: Dialog) => (setToast(null), setDialog(d));
  const close = () => setDialog(null);
  const done = (message: string) => (setDialog(null), setToast(message));

  const split = book.splitting;
  const b = balances(book);
  const advances = isCollecting(book, lastDay, today);
  const total = book.expenses.reduce((n, e) => n + e.amount, 0);
  const paid = book.expenses.reduce((n, e) => n + paidOf(e), 0);
  const some = book.expenses.length > 0;

  const add = (label: string, className = "") => (
    <button type="button" onClick={() => open({ is: "expense" })} aria-haspopup="dialog" className={`btn btn-primary ${className}`}>
      <Plus className="h-5 w-5" aria-hidden="true" />
      {label}
    </button>
  );
  const exportLink = (className: string) => (
    <a href={`/host/e/${slug}/expenses/export`} download className={`btn btn-secondary ${className}`}>
      <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
      Export to Excel
    </a>
  );
  const act = { busy, run, toast: setToast, open };

  return (
    <div className="flex flex-col gap-3.5 lg:gap-[18px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[1.625rem] leading-tight text-ink lg:text-[1.75rem]">Expenses</h1>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          {split && (
            <button type="button" onClick={() => open({ is: "who" })} aria-haspopup="dialog" className="btn btn-secondary max-sm:flex-1 max-sm:px-2.5">
              <Users className="h-5 w-5" aria-hidden="true" />
              Who’s sharing
            </button>
          )}
          {split && !book.ask && (
            <button type="button" onClick={() => open({ is: "ask" })} aria-haspopup="dialog" className="btn btn-secondary max-sm:flex-1">
              Ask for an advance
            </button>
          )}
          {some && exportLink("max-sm:hidden")}
          {(some || split) && add("Add an expense", "max-sm:flex-1 max-sm:px-2.5")}
        </div>
      </header>

      {toast && !dialog && (
        <p role="status" className="rounded-[14px] border border-[#bfe0ca] bg-leaf-soft px-4 py-3 font-semibold text-leaf">
          {toast}
        </p>
      )}
      {error && (
        <p role="alert" className="alert alert-error font-semibold">
          {error}
        </p>
      )}

      {!some && (
        <section className="card flex flex-col items-center gap-3 px-5 py-8 text-center lg:py-14">
          <h2 className="font-display text-[1.375rem] text-ink">What have you paid for?</h2>
          <p className="max-w-[46ch] text-ink-soft">Keep every cost of this event in one place: what it was, what’s been paid and what’s still due. {friendsSee ? "Your guests see it once you split the costs." : "Only you see this page."}</p>
          {add("Add the first expense")}
        </section>
      )}

      {!split && (
        <>
          {some && (
            <dl className="grid grid-cols-2 gap-3 rounded-[1.25rem] max-sm:border max-sm:border-line max-sm:bg-card max-sm:p-4 sm:grid-cols-3">
              {[
                ["Total", total, "max-sm:col-span-2"],
                ["Paid so far", paid, ""],
                ["Still to pay", total - paid, ""],
              ].map(([label, amount, span]) => (
                <div key={label} className={`sm:rounded-[1.25rem] sm:border sm:border-line sm:bg-card sm:px-5 sm:py-4 ${span}`}>
                  <dt className="text-sm text-ink-soft">{label}</dt>
                  <dd className="font-display text-[1.625rem] leading-tight tabular-nums text-ink">{rs(amount as number)}</dd>
                </div>
              ))}
            </dl>
          )}
          <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[1.25rem] bg-kumkum-soft px-5 py-3.5">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="font-semibold text-ink">Sharing the cost with others?</h2>
              <p>Ask for advances, see what each {book.one ? "guest" : "family"} owes and who pays whom.</p>
            </div>
            <button type="button" onClick={() => open({ is: "who" })} aria-haspopup="dialog" className="btn btn-secondary">
              <Users className="h-5 w-5" aria-hidden="true" />
              Split the cost
            </button>
          </section>
        </>
      )}

      {split && book.claims.map((c) => {
        const from = book.people.find((p) => p.id === c.from)?.name;
        const to = book.people.find((p) => p.id === c.to);
        return (
          <section key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[1.25rem] bg-haldi-soft px-5 py-3.5">
            <p className="wrap-names min-w-0 flex-1 basis-60 font-semibold">
              {from} marked {rs(c.amount)} {to?.host ? "" : `to ${to?.name} `}as paid{c.method === "cash" ? " in cash" : ""}. Did it arrive?
            </p>
            <span className="flex gap-2">
              <button type="button" disabled={busy} className="btn btn-primary btn-sm" aria-label={`Yes, ${from}’s ${rs(c.amount)} arrived`} onClick={() => run(() => answerClaimAction(slug, c.id, true), () => setToast(`${rs(c.amount)} from ${from} arrived.`))}>
                Yes, it did
              </button>
              <button type="button" disabled={busy} className="btn btn-secondary btn-sm" aria-label={`${from}’s ${rs(c.amount)} hasn’t arrived`} onClick={() => run(() => answerClaimAction(slug, c.id, false), () => setToast(`${from} will see that it hasn’t arrived yet.`))}>
                Not yet
              </button>
            </span>
          </section>
        );
      })}

      {split && (advances ? <Advances {...page} {...act} b={b} total={total} /> : <SettleUp {...page} {...act} b={b} total={total} />)}

      {some && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline gap-2.5">
            <h2 className={H2}>What it cost</h2>
            <span className="text-sm text-ink-soft">{many(book.expenses.length, "expense", "expenses")}</span>
          </div>
          <CostList {...page} open={(expense) => open({ is: "expense", expense })} isNew={isNew} />
          {anyNew && <p className="text-sm text-ink-soft">New: added by a friend since you last looked. You can change or remove any expense.</p>}
          {exportLink("self-start sm:hidden")}
        </section>
      )}

      {split && friendsSee && <HostUpi slug={slug} saved={book.people.find((p) => p.host)?.upi ?? book.ask?.upi ?? null} busy={busy} run={run} toast={setToast} />}
      {split && book.changes.length > 0 && (
        <details className="card px-5 py-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-kumkum">Changes{friendsSee ? ", as your guests see them" : ""}</summary>
          <ul className="divide-y divide-line">
            {book.changes.map((c) => (
              <li key={c.id} className="wrap-names py-2.5">
                {c.by ?? "You"} {c.what}
                <span className="block text-sm text-ink-soft">
                  {shortDay(c.at)}, {shortTime(c.at)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {dialog?.is === "who" && <WhoDialog {...page} families={families} onClose={close} onDone={done} onOut={(person) => open({ is: "out", person })} />}
      {dialog?.is === "expense" && <ExpenseDialog {...page} functions={functions} families={families} familyDays={familyDays} expense={dialog.expense && (book.expenses.find((e) => e.id === dialog.expense!.id) ?? dialog.expense)} onClose={close} onDone={done} />}
      {dialog?.is === "ask" && <AskDialog {...page} onClose={close} onDone={done} />}
      {dialog?.is === "got" && <GotDialog {...page} person={dialog.person} onClose={close} onDone={done} />}
      {dialog?.is === "out" && <OutDialog {...page} person={dialog.person} onClose={close} onDone={done} />}
    </div>
  );
}

type Act = Page & {
  b: Map<string, Balance>;
  total: number;
  busy: boolean;
  run: ReturnType<typeof useRun>["run"];
  toast: (t: string) => void;
  open: (d: Dialog) => void;
};

const sharersLine = (book: Page["book"]) => {
  const on = book.people.filter((p) => p.sharing);
  if (book.one) return `${many(on.length, "guest", "guests")} sharing`;
  return `${many(on.length, "family", "families")} sharing, ${many(on.reduce((n, p) => n + p.size, 0), "person", "people")}`;
};

function Advances({ slug, book, eventName, b, total, busy, run, toast, open }: Act) {
  const ask = book.ask!;
  const c = collecting(book, b);
  const host = book.people.find((p) => p.host)!;
  const others = book.people.filter((p) => p.sharing && !p.host);
  const nameOf = (id: string) => book.people.find((p) => p.id === id)?.name ?? "";
  return (
    <>
      <section className="flex flex-col gap-2.5 rounded-[1.25rem] bg-kumkum px-5 py-[18px] text-white lg:px-6 lg:py-[22px]">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <p className="text-sm font-semibold">Advances</p>
            <p className="font-display text-[1.625rem] leading-tight tabular-nums lg:text-[1.875rem]">
              {rs(c.in)} of {rs(c.asked)} in
            </p>
          </div>
          <p className="text-right max-sm:hidden">
            <span className="text-lg font-semibold">{rs(total)} in all</span>
            <br />
            <span className="text-sm">{sharersLine(book)}</span>
          </p>
        </div>
        <div className="h-2.5 rounded-full bg-white/25" aria-hidden="true">
          <div className="h-full rounded-full bg-haldi" style={{ width: `${c.asked ? Math.min(100, Math.round((100 * c.in) / c.asked)) : 0}%` }} />
        </div>
        <p>
          {c.hand >= 0
            ? `You’ve paid ${rs(c.bills)} of bills${c.givenBack ? ` and given back ${rs(c.givenBack)}` : ""}, so ${rs(c.hand)} is in hand.`
            : `You’ve paid ${rs(c.bills)} of bills, ${rs(-c.hand)} of it your own money.`}
        </p>
      </section>

      <div className="grid items-start gap-3.5 lg:grid-cols-2 lg:gap-4">
        <section className="card min-w-0 p-4 lg:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className={H2}>Advances</h2>
            <button type="button" onClick={() => open({ is: "ask" })} aria-haspopup="dialog" className="btn btn-quiet min-h-11 px-0">
              Change the advance
            </button>
          </div>
          <p className="text-sm text-ink-soft">{ask.by ? `Asked for by ${dayMonth(ask.by)}` : "No date set"}</p>
          <ul className="mt-2 divide-y divide-line">
            {others.map((p) => {
              const asked = askOf(ask, p);
              const got = advanceFrom(book, p.id);
              const left = asked - got;
              return (
                <li key={p.id} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2">
                  <span className="min-w-0 flex-1 basis-28">
                    <span className="wrap-names font-semibold">
                      {p.name} <span className="whitespace-nowrap tabular-nums">{rs(asked)}</span>
                    </span>
                    <span className={`block text-sm ${left <= 0 && got ? good : owing}`}>
                      {got && left > 0 ? `${rs(got)} in, ${rs(left)} to come` : got > asked ? `${rs(got)} in, ${rs(-left)} more than asked` : got ? "In" : asked ? "Not in yet" : "Not asked"}
                    </span>
                  </span>
                  {left > 0 && (
                    <span className="flex gap-2">
                      <ChatButton
                        href={chatLink(p.mobile, askMessage({ name: p.name, amount: left, host: host.name, event: eventName, ask }))}
                        label={p.askSent ? "Remind" : "Ask"}
                        name={`Send ${p.name} the message on WhatsApp`}
                        onOpen={() => run(() => askSentAction(slug, p.id))}
                      />
                      <button type="button" className="btn btn-secondary btn-sm" aria-haspopup="dialog" aria-label={`Record money from ${p.name}`} onClick={() => open({ is: "got", person: p })}>
                        It’s in
                      </button>
                    </span>
                  )}
                  {left <= 0 && got > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      className="btn btn-quiet min-h-11"
                      aria-label={`Undo ${p.name}’s advance`}
                      onClick={() => run(() => undoAdvanceAction(slug, p.id), () => toast(`${p.name}’s advance taken back off.`))}
                    >
                      Undo
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {c.dropped.length > 0 && (
            <>
              <h3 className="mt-3.5 font-semibold">Dropped out</h3>
              <ul>
                {c.dropped.map(({ id, due }) => (
                  <li key={id} className="flex min-h-14 items-center justify-between gap-3">
                    <span>
                      <span className="wrap-names font-semibold">{nameOf(id)}</span>
                      <span className="block text-sm">{due > 0 ? `Give back ${rs(due)}` : due < 0 ? `Still owes ${rs(-due)} for what’s booked` : "Nothing to give back or collect"}</span>
                    </span>
                    {due > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-secondary btn-sm"
                        aria-label={`Mark ${rs(due)} as given back to ${nameOf(id)}`}
                        onClick={() => run(() => markPaidAction(slug, { from: host.id, to: id, amount: due }), () => toast(`${rs(due)} given back to ${nameOf(id)}.`))}
                      >
                        Given back
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <PaymentsMade {...{ slug, book, busy, run, toast }} />
        </section>
        <Balances book={book} b={b} advances />
      </div>

      <section className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-[1.25rem] bg-kumkum-soft px-5 py-3.5">
        <p className="min-w-0 flex-1 basis-60">
          <strong className="font-semibold">Settle up after the event.</strong> Each advance comes off that {book.one ? "guest" : "family"}’s share. This opens by itself the day after.
        </p>
        <button type="button" disabled={busy} className="btn btn-secondary" onClick={() => run(() => settleNowAction(slug, true))}>
          Settle up now
        </button>
      </section>
    </>
  );
}

function SettleUp({ slug, book, eventName, b, total, busy, run, toast }: Act) {
  const host = book.people.find((p) => p.host)!;
  const me = b.get(host.id)!;
  // What the host has in it after any settling up; negative: still holding other families' advances.
  const mine = me.balance + me.share;
  const todo = whoPaysWhom(b);
  const notSplit = book.expenses.filter((e) => e.split === "none").reduce((n, e) => n + e.amount, 0);
  const person = (id: string) => book.people.find((p) => p.id === id)!;
  return (
    <>
      <section className="flex flex-wrap justify-between gap-x-8 gap-y-3 rounded-[1.25rem] bg-kumkum px-5 py-[18px] text-white lg:px-6 lg:py-[22px]">
        <div>
          <p className="font-display text-[1.625rem] leading-tight tabular-nums lg:text-[1.875rem]">
            {me.balance > 0 ? `You get back ${rs(me.balance)}` : me.balance < 0 ? `You owe ${rs(-me.balance)}` : "You’re all square"}
          </p>
          <p className="mt-1.5">
            {!book.advances.length ? `You paid ${rs(me.put)}.` : mine < 0 ? `You’re holding ${rs(-mine)} of the advances.` : `You’ve put in ${rs(mine)} of your own.`} {book.one ? "Your" : "Your family’s"} share is {rs(me.share)}.
          </p>
        </div>
        <div className="text-sm sm:text-right">
          <p className="text-lg font-semibold">{rs(total)} in all</p>
          <p className="mt-0.5">{sharersLine(book)}</p>
          {total > 0 && <p>{notSplit ? `${rs(notSplit)} of it isn’t split` : "All of it is shared"}</p>}
        </div>
      </section>
      {book.ask && (
        <button type="button" disabled={busy} className="btn btn-quiet min-h-11 self-start px-0" onClick={() => run(() => settleNowAction(slug, false))}>
          Back to advances
        </button>
      )}
      <div className="grid items-start gap-3.5 lg:grid-cols-2 lg:gap-4">
        <section className="card min-w-0 p-4 lg:p-5">
          {todo.length > 0 ? (
            <>
              <h2 className={H2}>{many(todo.length, "payment", "payments")} to square up</h2>
              <p className="mt-0.5 text-sm text-ink-soft">{todo.length === 1 ? "Do this" : "Do these"} and nobody owes anybody.</p>
              <ul className="mt-2 divide-y divide-line">
                {todo.map((t) => {
                  const from = person(t.from);
                  const to = person(t.to);
                  return (
                    <li key={t.from + t.to} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                      <span className="wrap-names min-w-0 flex-1 basis-28 font-semibold">
                        {from.host ? "You pay" : `${from.name} pays`} {to.host ? "you" : to.name}
                        <span className="block text-lg tabular-nums">{rs(t.amount)}</span>
                      </span>
                      <span className="flex gap-2">
                        {!from.host && (
                          <ChatButton
                            href={chatLink(from.mobile, settleMessage({ name: from.name, amount: t.amount, to: to.name, event: eventName, upi: to.host ? (book.ask?.upi ?? null) : null }))}
                            label="Remind"
                            name={`Remind ${from.name} on WhatsApp`}
                          />
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          className="btn btn-secondary btn-sm"
                          aria-label={`Mark ${rs(t.amount)} from ${from.name} to ${to.name} as paid`}
                          onClick={() => run(() => markPaidAction(slug, t), () => toast(`${rs(t.amount)} from ${from.name} to ${to.name} marked as paid.`))}
                        >
                          Paid
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <>
              <h2 className={H2}>All square</h2>
              <p className="mb-3 mt-1 text-ink-soft">{book.expenses.some((e) => e.payments.length) ? "Nobody owes anybody." : "Nothing has been paid yet."}</p>
              {book.settlements.length > 0 && <ChatButton href={chatLink(null, squareMessage(eventName))} label="Tell everyone on WhatsApp" />}
            </>
          )}
          <PaymentsMade {...{ slug, book, busy, run, toast }} />
        </section>
        <Balances book={book} b={b} advances={false} />
      </div>
    </>
  );
}

function PaymentsMade({ slug, book, busy, run, toast }: Pick<Act, "slug" | "book" | "busy" | "run" | "toast">) {
  if (!book.settlements.length) return null;
  const person = (id: string) => book.people.find((p) => p.id === id)!;
  return (
    <>
      <h3 className="mt-[18px] font-semibold">Payments made</h3>
      <ul className="divide-y divide-line">
        {book.settlements.map((t) => {
          const from = person(t.from);
          const to = person(t.to);
          return (
            <li key={t.id} className="flex min-h-11 items-center justify-between gap-2 text-sm">
              <span className="wrap-names min-w-0">
                {from.host ? "You" : from.name} paid {to.host ? "you" : to.name} {rs(t.amount)}
              </span>
              <button
                type="button"
                disabled={busy}
                className="btn btn-quiet min-h-11"
                aria-label={`Undo ${from.name} to ${to.name}`}
                onClick={() => run(() => undoPaidAction(slug, t.id), () => toast("Payment taken back off."))}
              >
                Undo
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Balances({ book, b, advances }: { book: Page["book"]; b: Map<string, Balance>; advances: boolean }) {
  const rows = book.people
    .filter((p) => p.sharing || (p.out && (b.get(p.id)!.put || b.get(p.id)!.full)))
    .map((p) => {
      const x = b.get(p.id)!;
      if (!advances) return { p, share: x.share, put: x.put, v: x.balance };
      // While advances come in: how far each family is towards its share of everything.
      const back = book.settlements.reduce((n, s) => n + (s.to === p.id ? s.amount : s.from === p.id ? -s.amount : 0), 0);
      const put = p.host ? Math.max(0, x.put - back) : x.put - back;
      return { p, share: x.full, put, v: put - x.full };
    });
  const head = "px-1 py-2 text-[0.8125rem] font-semibold text-ink-soft";
  const cell = "whitespace-nowrap px-1 py-2.5 text-right tabular-nums";
  return (
    <section className="card min-w-0 p-4 lg:p-5">
      <h2 className={H2}>{advances ? `How far each ${book.one ? "guest" : "family"} has got` : "Who owes, who’s owed"}</h2>
      {book.ask && <p className="text-sm text-ink-soft">{advances ? "Shares of everything entered so far, paid or not." : "Put in means bills paid plus any advance."}</p>}
      <div className="relative overflow-x-auto">
        <table className="mt-1.5 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={`${head} text-left`}>{book.one ? "Guest" : "Family"}</th>
              <th scope="col" className={`${head} text-right`}>Share</th>
              <th scope="col" className={`${head} text-right`}>{book.ask ? "Put in" : "Paid"}</th>
              <th scope="col" className={`${head} text-right`}>{advances ? "To go" : "Balance"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, share, put, v }) => (
              <tr key={p.id} className="border-b border-line last:border-b-0">
                <th scope="row" className="wrap-names px-1 py-2.5 text-left font-semibold">
                  {p.host ? `${p.name} (you)` : p.name}
                </th>
                <td className={cell}>{rs(share)}</td>
                <td className={cell}>{put < 0 ? `holds ${rs(-put)}` : rs(put)}</td>
                <td className={`${cell} ${v > 0 || (advances && v === 0) ? good : v < 0 ? owing : "font-semibold text-ink-soft"}`}>
                  {advances ? (v < 0 ? rs(-v) : v > 0 ? `${rs(v)} over` : "Done") : v > 0 ? `gets ${rs(v)}` : v < 0 ? `owes ${rs(-v)}` : "square"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Where friends pay the host back; shown to those who owe them. */
function HostUpi({ slug, saved, busy, run, toast }: { slug: string; saved: string | null; busy: boolean; run: Act["run"]; toast: Act["toast"] }) {
  const [upi, setUpi] = useState(saved ?? "");
  return (
    <form
      className="card flex flex-wrap items-end gap-3 px-5 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveHostUpiAction(slug, upi), () => toast("UPI ID saved."));
      }}
    >
      <label className="min-w-0 flex-1 basis-60">
        <span className="label">Your UPI ID</span>
        <input className="input" value={upi} maxLength={100} autoCapitalize="none" spellCheck={false} placeholder="name@bank" onChange={(e) => setUpi(e.target.value)} />
        <span className="hint">Only shown to someone who owes you.</span>
      </label>
      <button type="submit" disabled={busy || upi.trim() === (saved ?? "")} className="btn btn-secondary mb-5">
        Save
      </button>
    </form>
  );
}

function CostList({ book, today, open, isNew }: Page & { open: (e: SharedExpense) => void; isNew: (e: SharedExpense) => boolean }) {
  const split = book.splitting;
  const on = book.people.filter((p) => p.sharing).length;
  const rows = book.expenses.map((e) => {
    const left = dueOf(e);
    const by = [...new Set(e.payments.map((p) => p.by))].map((id) => book.people.find((p) => p.id === id)?.name);
    return {
      e,
      left,
      by: by.length ? by.join(", ") : "Nobody yet",
      how: splitShort(e, book.one) + (e.split !== "none" && e.shares.length < on ? `, ${e.shares.length} of ${on}` : ""),
      due: left && e.dueDate ? dayMonth(e.dueDate) : null,
      late: left > 0 && !!e.dueDate && e.dueDate < today,
      // When it was first paid, else when it was added.
      date: dayMonth(e.payments.map((p) => p.paidOn).sort()[0] ?? new Date(Date.parse(e.createdAt) + 330 * 60_000).toISOString().slice(0, 10)),
    };
  });
  const name = (e: SharedExpense) => (
    <button type="button" onClick={() => open(e)} aria-haspopup="dialog" className="wrap-names min-h-11 py-1.5 text-left text-[0.9375rem] font-semibold leading-snug text-kumkum underline underline-offset-[3px]">
      {e.title}
    </button>
  );
  const added = (e: SharedExpense) =>
    e.addedBy && (
      <span className="wrap-names block text-[0.8125rem] font-normal text-ink-soft">
        {isNew(e) && <span className="badge badge-partly mr-1.5">New</span>}
        added by {book.people.find((p) => p.id === e.addedBy)?.name}
      </span>
    );
  const colour = (r: (typeof rows)[number]) => (!r.left ? good : r.late ? "font-semibold text-danger" : owing);
  const th = "whitespace-nowrap border-b border-line bg-paper-deep p-3 text-left font-semibold";
  const td = "px-3 py-2 text-left";
  return (
    <>
      <div className="card relative overflow-x-auto max-sm:hidden">
        <table className="w-full min-w-[38.75rem] border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${th} pl-[18px]`}>Expense</th>
              <th scope="col" className={th}>Date</th>
              {split && <th scope="col" className={th}>Paid by</th>}
              {split && <th scope="col" className={th}>Split</th>}
              <th scope="col" className={th}>Still to pay</th>
              <th scope="col" className={`${th} pr-[18px] !text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.e.id}>
                <th scope="row" className="py-1 pl-[18px] pr-3 text-left">{name(r.e)}{added(r.e)}</th>
                <td className={`${td} whitespace-nowrap`}>{r.date}</td>
                {split && <td className={`${td} wrap-names`}>{r.by}</td>}
                {split && <td className={td}>{r.how}</td>}
                <td className={td}>
                  <span className={colour(r)}>{r.left ? rs(r.left) : "Paid"}</span> {r.due && <span className="text-[0.8125rem] text-ink-soft">by {r.due}</span>}
                </td>
                <td className={`${td} whitespace-nowrap pr-[18px] !text-right font-semibold tabular-nums`}>{rs(r.e.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="card divide-y divide-line px-4 py-1 sm:hidden">
        {rows.map((r) => (
          <li key={r.e.id} className="py-2">
            <div className="flex items-center justify-between gap-3">
              {name(r.e)}
              <span className="whitespace-nowrap font-semibold tabular-nums">{rs(r.e.amount)}</span>
            </div>
            {added(r.e)}
            {split && (
              <p className="wrap-names text-sm text-ink-soft">
                {r.by} · {r.how}
              </p>
            )}
            <p className={`text-sm ${colour(r)}`}>{r.left ? `${rs(r.left)} to pay${r.due ? ` by ${r.due}` : ""}` : "Paid"}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
