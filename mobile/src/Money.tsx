import { useState, type ReactNode } from "react";
import type { AppFunction, AppHostEvent } from "@lib/appApi";
import { CATEGORY_LABEL, formatRupees as rs, METHOD_LABEL, splitLabel, summarise, type Expense } from "@lib/expenses";
import { addsUp, mid, type SumLine } from "@lib/friends";
import { advanceFrom, askOf, balances, collecting, perHead, whoPaysWhom, type SharedBook, type SharedExpense } from "@lib/sharedExpenses";
import { SIDE_NAME } from "@lib/sides";
import { dayMonth, shortDay, shortTime } from "@lib/when";
import type { Detail } from "./EventPages";
import { dueOf, paidOf } from "./sums";
import { Avatar, Chips, many, Row, Section } from "./ui";

type Open = (d: Detail) => void;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const end = (amount: number, sub?: ReactNode) => (
  <>
    <b className="num">{rs(amount)}</b>
    {sub && <small className="soft">{sub}</small>}
  </>
);

/* ---------- The host's ---------- */

export function HostMoney({ e, open }: { e: AppHostEvent; open: Open }) {
  const costs = e.costs!;
  const list = costs.is === "wedding" ? costs.expenses : costs.book.expenses;
  if (!list.length && !(costs.is === "shared" && costs.book.splitting)) {
    return (
      <div className="hero">
        <h2>No costs yet</h2>
        <p>Add what you’ve paid for on the website, and it shows here.</p>
      </div>
    );
  }
  if (costs.is === "shared" && costs.book.splitting) return <HostShared book={costs.book} advances={costs.advances} open={open} />;

  const total = sum(list.map((x) => x.amount));
  const due = sum(list.map((x) => dueOf(x)));
  const s = costs.is === "wedding" ? summarise(costs.expenses, costs.settlements) : null;
  return (
    <>
      <section className="hero">
        <h2>{rs(total)} in all</h2>
        <p>{due ? `${rs(total - due)} paid, ${rs(due)} still to pay.` : "All of it is paid."}</p>
      </section>
      {s && (
        <Section title="Settle up, for what’s been paid so far">
          <div className="card">
            {(["bride", "groom"] as const).map((k) => (
              <Row key={k} title={SIDE_NAME[k]} sub={`Paid ${rs(s.side[k].hasPaid)}, share ${rs(s.side[k].shareOfPaid)}`} end={<Balance v={s.side[k].balance} />} />
            ))}
          </div>
          {s.owes && <p>{SIDE_NAME[s.owes.from]} owes {SIDE_NAME[s.owes.to].toLowerCase()} {rs(s.owes.amount)}.</p>}
        </Section>
      )}
      <Section title={many(list.length, "expense", "expenses")}>
        <div className="card">
          {costs.is === "wedding"
            ? [...costs.expenses]
                .sort((a, b) => (dueOf(b) > 0 ? 1 : 0) - (dueOf(a) > 0 ? 1 : 0) || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9") || a.title.localeCompare(b.title))
                .map((x) => <Row key={x.id} title={x.title} sub={`${CATEGORY_LABEL[x.category]} · ${splitLabel(x)}`} end={end(x.amount, dueText(x))} onClick={() => open({ is: "expense", id: x.id })} />)
            : [...costs.book.expenses].reverse().map((x) => <Row key={x.id} title={x.title} sub={dueText(x)} end={end(x.amount)} onClick={() => open({ is: "expense", id: x.id })} />)}
        </div>
      </Section>
    </>
  );
}

const dueText = (x: { amount: number; payments: { amount: number }[]; dueDate: string | null }) => {
  const due = dueOf(x);
  return due ? `${due === x.amount ? "Not paid" : `${rs(due)} due`}${x.dueDate ? ` by ${dayMonth(x.dueDate)}` : ""}` : "Paid";
};

function HostShared({ book, advances, open }: { book: SharedBook; advances: boolean; open: Open }) {
  const b = balances(book);
  const host = book.people.find((p) => p.host)!;
  const me = b.get(host.id)!;
  const total = sum(book.expenses.map((x) => x.amount));
  const sharing = book.people.filter((p) => p.sharing);
  const c = advances ? collecting(book, b) : null;
  return (
    <>
      <section className={`hero${!c && me.balance < 0 ? " warn" : ""}`}>
        <h2>{c ? `${rs(c.in)} of ${rs(c.asked)} in` : me.balance > 0 ? `You get back ${rs(me.balance)}` : me.balance < 0 ? `You owe ${rs(-me.balance)}` : "You’re all square"}</h2>
        <p>
          {c
            ? c.hand >= 0
              ? `You’ve paid ${rs(c.bills)} of bills${c.givenBack ? ` and given back ${rs(c.givenBack)}` : ""}, so ${rs(c.hand)} is in hand.`
              : `You’ve paid ${rs(c.bills)} of bills, ${rs(-c.hand)} of it your own money.`
            : `Your family’s share is ${rs(me.share)}.`}
        </p>
        <p>
          {rs(total)} in all. {many(sharing.length, "family", "families")} sharing, {many(sum(sharing.map((p) => p.size)), "person", "people")}.
        </p>
      </section>
      {book.claims.map((x) => (
        <p key={x.id} className="note" role="status">
          {book.people.find((p) => p.id === x.from)?.name} marked {rs(x.amount)} {x.to === host.id ? "" : `to ${book.people.find((p) => p.id === x.to)?.name} `}as paid. Say on the website whether it arrived.
        </p>
      ))}
      <Book book={book} me={host.id} advances={advances} hostName="You" open={open} />
    </>
  );
}

/* ---------- Balances, expenses and changes: the host's and a friend's alike ---------- */

export function Book({ book, me, advances, hostName, open }: { book: SharedBook; me: string | null; advances: boolean; hostName: string; open: Open }) {
  const [tab, setTab] = useState<"first" | "expenses" | "changes">("first");
  const name = (id: string) => named(book, id, me);
  return (
    <>
      <Chips
        label="Show"
        items={[
          ["first", advances ? "Advances" : "Balances"],
          ["expenses", "Expenses"],
          ["changes", "Changes"],
        ]}
        current={tab}
        pick={setTab}
      />
      {tab === "first" && (advances ? <Advances book={book} name={name} /> : <Balances book={book} name={name} />)}
      {tab === "expenses" &&
        (book.expenses.length ? (
          <div className="card">
            {[...book.expenses].reverse().map((x) => {
              const mine = x.shares.find((s) => s.person === me);
              const by = [...new Set(x.payments.map((p) => p.by))].map((id) => (id === me ? "You" : (book.people.find((p) => p.id === id)?.name ?? "Someone")));
              return (
                <Row
                  key={x.id}
                  title={x.title}
                  sub={by.length ? `${by.join(", ")} paid${dueOf(x) ? ` ${rs(paidOf(x))} so far` : ""}` : "Not paid yet"}
                  end={end(x.amount, x.split === "none" ? "Not split" : mine ? `Your share ${rs(mine.share)}` : "You’re not in it")}
                  onClick={() => open({ is: "expense", id: x.id })}
                />
              );
            })}
          </div>
        ) : (
          <p className="soft">No expenses yet.</p>
        ))}
      {tab === "changes" &&
        (book.changes.length ? (
          <div className="card">
            {book.changes.map((c) => (
              <Row key={c.id} title={`${c.by ?? hostName} ${c.what}`} sub={`${shortDay(c.at)}, ${shortTime(c.at)}`} />
            ))}
          </div>
        ) : (
          <p className="soft">Nothing yet.</p>
        ))}
    </>
  );
}

function named(book: SharedBook, id: string, me: string | null) {
  const p = book.people.find((x) => x.id === id);
  // A host who hasn't given a name is "You" in their own book.
  return !p ? "Someone" : id === me ? (p.name === "You" ? "You" : `${p.name} (you)`) : p.name;
}

const Balance = ({ v }: { v: number }) =>
  v === 0 ? (
    <span className="small soft">all square</span>
  ) : (
    <span className={v > 0 ? "gets" : "owes"}>
      <span className="num">{rs(Math.abs(v))}</span>
      <small>{v > 0 ? "gets back" : "owes"}</small>
    </span>
  );

function Balances({ book, name }: { book: SharedBook; name: (id: string) => string }) {
  const [opened, setOpened] = useState<string | null>(null);
  const b = balances(book);
  const rows = book.people.filter((p) => p.sharing || (p.out && (b.get(p.id)!.share || b.get(p.id)!.put)));
  const moves = whoPaysWhom(b);
  const lines = (list: SumLine[]) =>
    list.map((l, i) => (
      <div key={i}>
        <span>
          {l.title}
          <span className="small soft" style={{ display: "block" }}>{l.how}</span>
        </span>
        <span className="num">{rs(l.amount)}</span>
      </div>
    ));
  return (
    <>
      <Section title="Everyone">
        <p className="small soft">Tap a family to see how it adds up.</p>
        <ul className="card">
          {rows.map((p) => {
            const x = b.get(p.id)!;
            const put = x.balance + x.share;
            const on = opened === p.id;
            const s = on ? addsUp(book, p.id) : null;
            return (
              <li key={p.id}>
                <button type="button" className="row" aria-expanded={on} onClick={() => setOpened(on ? null : p.id)}>
                  <Avatar name={p.name} />
                  <span className="grow">
                    <span style={{ display: "block" }}>{name(p.id)}</span>
                    <span className="small soft" style={{ display: "block" }}>
                      {put < 0 ? `Holds ${rs(-put)}` : `Paid ${rs(put)}`}, share {rs(x.share)}
                    </span>
                  </span>
                  <span className="end">
                    <Balance v={x.balance} />
                  </span>
                </button>
                {s && (
                  <div className="sumup">
                    <h3>Share {rs(x.share)}</h3>
                    {s.shares.length ? lines(s.shares) : <p className="small soft">Not in anything that’s been paid.</p>}
                    {s.moved.length > 0 && (
                      <>
                        <h3>{rs(x.paid)} of bills paid, and money sent</h3>
                        {lines(s.moved)}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      <Section title="Who pays whom">
        {moves.length ? (
          <div className="card">
            {moves.map((m) => (
              <Row key={m.from + m.to} low title={`${name(m.from)} pays ${name(m.to)}`} end={<b className="num">{rs(m.amount)}</b>} />
            ))}
          </div>
        ) : (
          <p className="soft">Nobody owes anybody.</p>
        )}
      </Section>
    </>
  );
}

function Advances({ book, name }: { book: SharedBook; name: (id: string) => string }) {
  const ask = book.ask!;
  const rows = book.people.filter((p) => !p.host && p.sharing && (askOf(ask, p) || advanceFrom(book, p.id)));
  const got = sum(rows.map((p) => advanceFrom(book, p.id)));
  return (
    <Section title="Who has sent it">
      <p className="small soft">
        {rs(got)} of {rs(sum(rows.map((p) => askOf(ask, p))))} is in.{ask.by && ` Asked for by ${dayMonth(ask.by)}.`}
      </p>
      {rows.length > 0 && (
        <div className="card">
          {rows.map((p) => {
            const mine = advanceFrom(book, p.id);
            const left = askOf(ask, p) - mine;
            return (
              <Row
                key={p.id}
                lead={<Avatar name={p.name} on={mine > 0} />}
                title={name(p.id)}
                sub={many(p.size, "person", "people")}
                end={
                  <>
                    {mine > 0 && <span className="gets num" style={{ display: "block" }}>{rs(mine)} in</span>}
                    {left > 0 && <span className="owes num" style={{ display: "block" }}>{rs(left)} to come</span>}
                  </>
                }
              />
            );
          })}
        </div>
      )}
      <p className="small soft">It counts towards each family’s share of the final cost. Anything over comes back to them.</p>
    </Section>
  );
}

/* ---------- One expense ---------- */

const HOW: Record<SharedExpense["split"], string> = {
  size: "Split equally per person",
  equal: "Split equally per family",
  veg: "Split by how many eat non-veg",
  exact: "Split into set amounts",
  none: "Not split: whoever paid keeps this cost",
};

export function CostDetail({ book, x, me, hostName }: { book: SharedBook; x: SharedExpense; me: string | null; hostName: string }) {
  const who = (id: string) => (id === me ? "You" : (book.people.find((p) => p.id === id)?.name ?? "Someone"));
  const left = dueOf(x);
  const per = perHead(x.split, x.amount, x.shares);
  const adder = x.addedBy ? who(x.addedBy) : hostName;
  return (
    <>
      <section className="card pad">
        <p style={{ fontSize: "1.75rem", lineHeight: "2.25rem" }} className="num">{rs(x.amount)}</p>
        {x.payments.map((p, i) => (
          <p key={i}>
            {who(p.by)} paid {rs(p.amount)} on {dayMonth(p.paidOn)}.
          </p>
        ))}
        {left > 0 && <p className="owes">{rs(left)} is still to be paid{x.dueDate ? `, by ${dayMonth(x.dueDate)}` : ""}.</p>}
        {book.splitting && (
          <p className="soft">
            {HOW[x.split]}
            {per && `, ${per.each} each`}.
          </p>
        )}
      </section>
      {book.splitting && x.shares.length > 0 && (
        <Section title="Shares">
          <div className="card">
            {x.shares.map((s) => (
              <Row
                key={s.person}
                low
                title={named(book, s.person, me)}
                sub={[x.split === "size" ? many(s.weight, "person", "people") : x.split === "veg" ? `${s.weight} non-veg` : null, s.set ? `Set by ${hostName === "You" ? "you" : mid(hostName)}` : null].filter(Boolean).join(" · ")}
                end={<b className="num">{rs(s.share)}</b>}
              />
            ))}
          </div>
        </Section>
      )}
      {(x.vendor || x.notes) && (
        <Section title="Details">
          <div className="card">
            {x.vendor && <Row low title={x.vendor} sub="Paid to" />}
            {x.notes && <Row low title={x.notes} sub="Notes" />}
          </div>
        </Section>
      )}
      <p className="small soft">
        Added by {adder === "You" ? "you" : mid(adder)}.{x.billPath && " The bill is on the website."}
      </p>
    </>
  );
}

export function WeddingDetail({ x, functions }: { x: Expense; functions: AppFunction[] }) {
  const left = dueOf(x);
  const fn = functions.find((f) => f.id === x.functionId);
  return (
    <>
      <section className="card pad">
        <p style={{ fontSize: "1.75rem", lineHeight: "2.25rem" }} className="num">{rs(x.amount)}</p>
        <p className={left ? "owes" : "gets"}>{left ? `${rs(left)} still to pay${x.dueDate ? `, by ${dayMonth(x.dueDate)}` : ""}` : "Paid in full"}</p>
        <p className="soft">{splitLabel(x)}</p>
      </section>
      {x.payments.length > 0 && (
        <Section title="Payments">
          <div className="card">
            {x.payments.map((p) => (
              <Row key={p.id} title={SIDE_NAME[p.paidBy]} sub={[dayMonth(p.paidOn), METHOD_LABEL[p.method], p.note].filter(Boolean).join(" · ")} end={<b className="num">{rs(p.amount)}</b>} />
            ))}
          </div>
        </Section>
      )}
      <Section title="Details">
        <div className="card">
          <Row low title={fn?.name ?? "General"} sub={`For · ${CATEGORY_LABEL[x.category]}`} />
          {x.vendor && <Row low title={x.vendor} sub="Paid to" />}
          {x.notes && <Row low title={x.notes} sub="Notes" />}
        </div>
      </Section>
      {x.billPath && <p className="small soft">The bill is on the website.</p>}
    </>
  );
}
