import { ArrowLeftRight, ChevronRight, HandCoins, MessageCircle, Plus, Trash2, Users } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import type { AppChange, AppEvent, AppFunction, AppHostEvent } from "@lib/appApi";
import { CATEGORY_LABEL, formatRupees as rs, METHOD_LABEL, splitLabel, summarise, type Expense } from "@lib/expenses";
import { addsUp, canChange, mid, nameIn, type SumLine } from "@lib/friends";
import {
  advanceFrom, askMessage, askOf, balances, chatLink, collecting, perHead, settleAllMessage, settleMessage, squareMessage, whoPaysWhom,
  type Balance as Sums, type SharedBook, type SharedExpense,
} from "@lib/sharedExpenses";
import { SIDE_NAME } from "@lib/sides";
import { dayMonth, shortDay, shortTime } from "@lib/when";
import { useSaving } from "./api";
import { BillSection } from "./Bill";
import type { Act, Detail } from "./EventPages";
import { dueOf, paidOf } from "./sums";
import { Avatar, Box, Chips, many, Row, Section, Sure } from "./ui";

type Open = (d: Detail) => void;
type Shared = Extract<NonNullable<AppHostEvent["costs"]>, { is: "shared" }>;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const end = (amount: number, sub?: ReactNode) => (
  <>
    <b className="num">{rs(amount)}</b>
    {sub && <small className="soft">{sub}</small>}
  </>
);

/* ---------- The host's ---------- */

export function HostMoney({ e, open, act }: { e: AppHostEvent; open: Open; act: Act }) {
  const costs = e.costs!;
  const list = costs.is === "wedding" ? costs.expenses : costs.book.expenses;
  const edit = costs.is === "shared" && costs.edit;
  const add = edit && list.length > 0 && <AddButton open={open} />;
  const offer = edit && (
    <section className="card pad">
      <h2 style={{ fontWeight: 500 }}>Sharing the cost with others?</h2>
      <p className="soft">Ask for advances, see what each family owes and who pays whom.</p>
      <p style={{ paddingTop: 12 }}>
        <button type="button" className="btn tonal" onClick={() => open({ is: "sharers" })}>
          <Users size={20} aria-hidden /> Split the cost
        </button>
      </p>
    </section>
  );
  if (costs.is === "shared" && costs.book.splitting) return <HostShared e={e} costs={costs} open={open} act={act} />;
  if (!list.length) {
    return edit ? (
      <>
        <section className="stack">
          <h2 className="ask">What have you paid for?</h2>
          <p className="soft">Keep every cost in one place: what it was, what’s been paid and what’s still due. {edit.friendsSee ? "Your guests see it once you split the costs." : "Only you see this page."}</p>
          <p>
            <button type="button" className="btn" onClick={() => open({ is: "cost" })}>
              <Plus size={20} aria-hidden /> Add the first expense
            </button>
          </p>
        </section>
        {offer}
      </>
    ) : (
      <div className="hero">
        <h2>No costs yet</h2>
        <p>Add what you’ve paid for on the website, and it shows here.</p>
      </div>
    );
  }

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
      {offer}
      {add}
    </>
  );
}

const AddButton = ({ open }: { open: Open }) => (
  <button type="button" className="fab" onClick={() => open({ is: "cost" })}>
    <Plus size={24} aria-hidden /> Add expense
  </button>
);

const dueText = (x: { amount: number; payments: { amount: number }[]; dueDate: string | null }) => {
  const due = dueOf(x);
  return due ? `${due === x.amount ? "Not paid" : `${rs(due)} due`}${x.dueDate ? ` by ${dayMonth(x.dueDate)}` : ""}` : "Paid";
};

type Tab = "balances" | "settle" | "advances" | "shares" | "expenses" | "changes";

function HostShared({ e, costs, open, act }: { e: AppHostEvent; costs: Shared; open: Open; act: Act }) {
  const { book, advances } = costs;
  const [picked, setTab] = useState<Tab | null>(null);
  const b = balances(book);
  const host = book.people.find((p) => p.host)!;
  const me = b.get(host.id)!;
  const total = sum(book.expenses.map((x) => x.amount));
  const sharing = book.people.filter((p) => p.sharing);
  const c = advances ? collecting(book, b) : null;
  const moves = whoPaysWhom(b);
  const tabs: [Tab, string][] = [...(advances ? ([["advances", "Advances"], ["shares", "Shares"]] as [Tab, string][]) : ([["balances", "Balances"], ["settle", "Settle up"]] as [Tab, string][])), ["expenses", "Expenses"], ["changes", "Changes"]];
  // Settling up may have opened since a tab was picked.
  const tab = tabs.some(([t]) => t === picked) ? picked! : tabs[0][0];
  const edit = costs.edit;
  const people = `${many(sharing.length, "family", "families")}, ${many(sum(sharing.map((p) => p.size)), "person", "people")}`;
  const more = edit && (
    <div className="card">
      <Row lead={<Users size={24} aria-hidden />} title="Who’s sharing" sub={people} end={<ChevronRight size={20} aria-hidden />} onClick={() => open({ is: "sharers" })} />
      {!book.ask && <Row lead={<HandCoins size={24} aria-hidden />} title="Ask for an advance" sub="Money before the event, to book things with" end={<ChevronRight size={20} aria-hidden />} onClick={() => open({ is: "ask" })} />}
      {book.ask && !advances && <Row lead={<ArrowLeftRight size={24} aria-hidden />} title="Back to advances" sub="Settling up waits until you open it again" onClick={() => act.run({ do: "settling", on: false }, "Back to advances.")} />}
    </div>
  );
  return (
    <>
      <section className={`hero${!c && me.balance < 0 ? " warn" : ""}`}>
        <h2>{c ? `${rs(c.in)} of ${rs(c.asked)} in` : me.balance > 0 ? `You get back ${rs(me.balance)}` : me.balance < 0 ? `You owe ${rs(-me.balance)}` : "You’re all square"}</h2>
        {c && (
          <div className="meter" aria-hidden>
            <div style={{ width: `${c.asked ? Math.min(100, Math.round((100 * c.in) / c.asked)) : 0}%` }} />
          </div>
        )}
        <p>
          {c
            ? c.hand >= 0
              ? `You’ve paid ${rs(c.bills)} of bills${c.givenBack ? ` and given back ${rs(c.givenBack)}` : ""}, so ${rs(c.hand)} is in hand.`
              : `You’ve paid ${rs(c.bills)} of bills, ${rs(-c.hand)} of it your own money.`
            : `${rs(total)} in all. Your family’s share is ${rs(me.share)}.`}
        </p>
        {!c && moves.length > 0 && (
          <p style={{ paddingTop: 16 }}>
            <a className="btn" href={chatLink(null, settleAllMessage({ event: e.name, lines: moves.map((m) => ({ from: nameIn(book, m.from), to: nameIn(book, m.to), amount: m.amount })), seeIt: !!edit?.friendsSee }))}>
              <MessageCircle size={20} aria-hidden /> Ask everyone to pay
            </a>
          </p>
        )}
      </section>
      <Claims book={book} me={host.id} all act={act} />
      <Chips label="Show" items={tabs} current={tab} pick={setTab} />
      {tab === "balances" && <Balances book={book} me={host.id} open={open} />}
      {tab === "settle" && <SettleUp e={e} book={book} b={b} act={edit && act} />}
      {tab === "advances" && <HostAdvances e={e} book={book} b={b} open={open} act={edit && act} />}
      {tab === "shares" && <Shares book={book} b={b} me={host.id} />}
      {tab === "expenses" && <Expenses book={book} me={host.id} open={open} />}
      {tab === "changes" && <Changes book={book} hostName="You" />}
      {(tab === "settle" || tab === "advances" || tab === "balances") && more}
      {tab === "advances" && edit && (
        <div>
          <p className="small soft">Settle up after the event. Each advance comes off that family’s share, and this opens by itself the day after.</p>
          <button type="button" className="btn text start" disabled={act.busy} onClick={() => act.run({ do: "settling", on: true }, "Settling up is open.")}>
            Settle up now
          </button>
        </div>
      )}
      {tab === "settle" && edit?.friendsSee && <UpiBox key={host.upi ?? book.ask?.upi ?? ""} saved={host.upi ?? book.ask?.upi ?? null} act={act} />}
      {edit && <AddButton open={open} />}
    </>
  );
}

const Mini = ({ label, name, href, tonal, disabled, go }: { label: string; name: string; href?: string; tonal?: boolean; disabled?: boolean; go?: () => void }) =>
  href ? (
    <a className={`btn mini ${tonal ? "tonal" : "line"}`} href={href} aria-label={name} onClick={go}>{label}</a>
  ) : (
    <button type="button" className={`btn mini ${tonal ? "tonal" : "line"}`} aria-label={name} disabled={disabled} onClick={go}>{label}</button>
  );

/** A line with something to do about it. */
const Todo = ({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) => (
  <div className="row todo">
    <span className="grow">
      <span style={{ display: "block" }}>{title}</span>
      {sub && <span className="small soft" style={{ display: "block" }}>{sub}</span>}
    </span>
    {children && <span className="minis">{children}</span>}
  </div>
);

function SettleUp({ e, book, b, act }: { e: AppHostEvent; book: SharedBook; b: Map<string, Sums>; act?: Act }) {
  const moves = whoPaysWhom(b);
  const person = (id: string) => book.people.find((p) => p.id === id)!;
  return (
    <>
      {moves.length ? (
        <Section title={`${many(moves.length, "payment", "payments")} to square up`}>
          <p className="small soft">Do these and nobody owes anybody.</p>
          <div className="card">
            {moves.map((t) => {
              const from = person(t.from);
              const to = person(t.to);
              return (
                <Todo key={t.from + t.to} title={`${from.host ? "You pay" : `${from.name} pays`} ${to.host ? "you" : to.name}`} sub={rs(t.amount)}>
                  {act && (
                    <>
                      {!from.host && <Mini tonal label="Remind" name={`Remind ${from.name} on WhatsApp`} href={chatLink(from.mobile, settleMessage({ name: from.name, amount: t.amount, to: nameIn(book, to.id), event: e.name, upi: to.host ? (book.ask?.upi ?? to.upi) : null }))} />}
                      <Mini label="Paid" name={`Mark ${rs(t.amount)} from ${from.name} to ${to.name} as paid`} disabled={act.busy} go={() => act.run({ do: "paid", ...t }, `${rs(t.amount)} from ${from.host ? "you" : from.name} to ${to.host ? "you" : to.name} marked as paid.`)} />
                    </>
                  )}
                </Todo>
              );
            })}
          </div>
        </Section>
      ) : (
        <Section title="All square">
          <p className="soft">{book.expenses.some((x) => x.payments.length) ? "Nobody owes anybody." : "Nothing has been paid yet."}</p>
          {book.settlements.length > 0 && (
            <p>
              <a className="btn tonal" href={chatLink(null, squareMessage(e.name))}>
                <MessageCircle size={20} aria-hidden /> Tell everyone on WhatsApp
              </a>
            </p>
          )}
        </Section>
      )}
      <Made book={book} act={act} />
    </>
  );
}

function Made({ book, act }: { book: SharedBook; act?: Act }) {
  if (!book.settlements.length) return null;
  const person = (id: string) => book.people.find((p) => p.id === id)!;
  return (
    <Section title="Payments made">
      <div className="card">
        {book.settlements.map((t) => (
          <Todo key={t.id} title={`${person(t.from).host ? "You" : person(t.from).name} paid ${person(t.to).host ? "you" : person(t.to).name}`} sub={rs(t.amount)}>
            {act && <button type="button" className="btn text" disabled={act.busy} aria-label={`Undo ${person(t.from).name} to ${person(t.to).name}, ${rs(t.amount)}`} onClick={() => act.run({ do: "paid-undo", id: t.id }, "Payment taken back off.")}>Undo</button>}
          </Todo>
        ))}
      </div>
    </Section>
  );
}

function HostAdvances({ e, book, b, open, act }: { e: AppHostEvent; book: SharedBook; b: Map<string, Sums>; open: Open; act?: Act }) {
  const ask = book.ask!;
  const host = book.people.find((p) => p.host)!;
  const person = (id: string) => book.people.find((p) => p.id === id)!;
  const { dropped } = collecting(book, b);
  return (
    <>
      <section className="sect">
        <div className="apart">
          <p className="soft">
            {[ask.mode === "own" ? "Different amounts" : `${rs(ask.rate ?? 0)} a ${ask.mode}`, ask.by && `by ${dayMonth(ask.by)}`].filter(Boolean).join(", ")}
          </p>
          {act && <button type="button" className="btn text" aria-label="Change the advance" onClick={() => open({ is: "ask" })}>Change</button>}
        </div>
        <div className="card">
          {book.people.filter((p) => p.sharing && !p.host).map((p) => {
            const asked = askOf(ask, p);
            const got = advanceFrom(book, p.id);
            const left = asked - got;
            return (
              <Todo
                key={p.id}
                title={p.name}
                sub={got && left > 0 ? `${rs(got)} in, ${rs(left)} to come` : got > asked ? `${rs(got)} in, ${rs(-left)} more than asked` : got ? `${rs(got)} in` : asked ? `${rs(asked)}, not in yet` : "Not asked"}
              >
                {act && left > 0 && (
                  <>
                    <Mini
                      tonal
                      label={p.askSent ? "Remind" : "Ask"}
                      name={`Send ${p.name} the message on WhatsApp`}
                      href={chatLink(p.mobile, askMessage({ name: p.name, amount: left, host: nameIn(book, host.id), event: e.name, ask }))}
                      go={() => void act.run({ do: "ask-sent", person: p.id }, null)}
                    />
                    <Mini label="It’s in" name={`Record money from ${p.name}`} go={() => open({ is: "got", id: p.id })} />
                  </>
                )}
                {act && left <= 0 && got > 0 && (
                  <button type="button" className="btn text" disabled={act.busy} aria-label={`Undo ${p.name}’s advance`} onClick={() => act.run({ do: "advance-undo", person: p.id, had: got }, `${p.name}’s advance taken back off.`)}>
                    Undo
                  </button>
                )}
              </Todo>
            );
          })}
        </div>
      </section>
      {dropped.length > 0 && (
        <Section title="Dropped out">
          <div className="card">
            {dropped.map(({ id, due }) => (
              <Todo key={id} title={person(id).name} sub={due > 0 ? `Give back ${rs(due)}` : due < 0 ? `Still owes ${rs(-due)} for what’s booked` : "Nothing to give back or collect"}>
                {act && due > 0 && <Mini label="Given back" name={`Mark ${rs(due)} as given back to ${person(id).name}`} disabled={act.busy} go={() => act.run({ do: "paid", from: host.id, to: id, amount: due }, `${rs(due)} given back to ${person(id).name}.`)} />}
              </Todo>
            ))}
          </div>
        </Section>
      )}
      <Made book={book} act={act} />
    </>
  );
}

/** While advances come in: how far each family is towards its share of everything. */
function Shares({ book, b, me }: { book: SharedBook; b: Map<string, Sums>; me: string }) {
  const rows = book.people.filter((p) => p.sharing || (p.out && (b.get(p.id)!.put || b.get(p.id)!.full)));
  return (
    <section className="sect">
      <p className="small soft">Shares of everything entered so far, paid or not.</p>
      <div className="card">
        {rows.map((p) => {
          const x = b.get(p.id)!;
          const back = sum(book.settlements.map((s) => (s.to === p.id ? s.amount : s.from === p.id ? -s.amount : 0)));
          const put = p.host ? Math.max(0, x.put - back) : x.put - back;
          const v = put - x.full;
          return (
            <Row
              key={p.id}
              lead={<Avatar name={p.name} />}
              title={named(book, p.id, me)}
              sub={`Share ${rs(x.full)}, ${put < 0 ? `holds ${rs(-put)}` : `put in ${rs(put)}`}`}
              end={v === 0 ? <span className="gets">Done</span> : <span className={v < 0 ? "owes" : "gets"}><span className="num">{rs(Math.abs(v))}</span><small>{v < 0 ? "to go" : "over"}</small></span>}
            />
          );
        })}
      </div>
    </section>
  );
}

/* ---------- The host's and a friend's alike ---------- */

/** "I've paid", waiting for whoever is owed. The host can answer for anyone (`all`). */
export function Claims({ book, me, all, act }: { book: SharedBook; me: string | null; all?: boolean; act: Act }) {
  const name = (id: string) => book.people.find((p) => p.id === id)?.name ?? "Someone";
  return book.claims.filter((c) => all || c.to === me).map((c) => (
    <section key={c.id} className="note block">
      <p>
        {name(c.from)} marked {rs(c.amount)} {c.to === me ? "" : `to ${name(c.to)} `}as paid{c.method === "cash" ? " in cash" : ""}. Did it arrive?
      </p>
      <div className="acts">
        <button type="button" className="btn" disabled={act.busy} onClick={() => act.run({ do: "arrived", id: c.id, yes: true }, `${rs(c.amount)} from ${name(c.from)} arrived.`)}>
          Yes, it did
        </button>
        <button type="button" className="btn line" disabled={act.busy} onClick={() => act.run({ do: "arrived", id: c.id, yes: false }, `${name(c.from)} will see that it hasn’t arrived yet.`)}>
          Not yet
        </button>
      </div>
    </section>
  ));
}

/** Where to pay them; only shown to someone who owes them. */
export function UpiBox({ saved, act }: { saved: string | null; act: Act }) {
  const [upi, setUpi] = useState(saved ?? "");
  return (
    <form className="stack" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), void act.run({ do: "upi", upi }, upi.trim() ? "UPI ID saved." : "UPI ID removed."))}>
      <Box label="Your UPI ID" hint="Only shown to someone who owes you.">
        <input className="field" maxLength={100} inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} value={upi} onChange={(x) => setUpi(x.target.value)} />
      </Box>
      {upi.trim() !== (saved ?? "") && (
        <p>
          <button className="btn line" disabled={act.busy}>Save UPI ID</button>
        </p>
      )}
    </form>
  );
}

/** A friend's Balances or Advances, Expenses and Changes. */
export function Friends({ book, me, advances, hostName, open }: { book: SharedBook; me: string | null; advances: boolean; hostName: string; open: Open }) {
  const [tab, setTab] = useState<"first" | "expenses" | "changes">("first");
  return (
    <>
      <Chips label="Show" items={[["first", advances ? "Advances" : "Balances"], ["expenses", "Expenses"], ["changes", "Changes"]]} current={tab} pick={setTab} />
      {tab === "first" && (advances ? <Advances book={book} me={me} /> : <Balances book={book} me={me} moves open={open} />)}
      {tab === "expenses" && <Expenses book={book} me={me} open={open} />}
      {tab === "changes" && <Changes book={book} hostName={hostName} />}
    </>
  );
}

function Expenses({ book, me, open }: { book: SharedBook; me: string | null; open: Open }) {
  if (!book.expenses.length) return <p className="soft">No expenses yet.</p>;
  return (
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
  );
}

const Changes = ({ book, hostName }: { book: SharedBook; hostName: string }) =>
  book.changes.length ? (
    <div className="card">
      {book.changes.map((c) => (
        <Row key={c.id} title={`${c.by ?? hostName} ${c.what}`} sub={`${shortDay(c.at)}, ${shortTime(c.at)}`} />
      ))}
    </div>
  ) : (
    <p className="soft">Nothing yet.</p>
  );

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

function Balances({ book, me, moves, open }: { book: SharedBook; me: string | null; /** Also list who pays whom. */ moves?: boolean; open: Open }) {
  const b = balances(book);
  const rows = book.people.filter((p) => p.sharing || (p.out && (b.get(p.id)!.share || b.get(p.id)!.put)));
  const list = moves ? whoPaysWhom(b) : [];
  return (
    <>
      <section className="sect">
        <div className="card">
          {rows.map((p) => {
            const x = b.get(p.id)!;
            return <Row key={p.id} lead={<Avatar name={p.name} />} title={named(book, p.id, me)} sub={paidAndShare(x)} end={<Balance v={x.balance} />} onClick={() => open({ is: "sum", id: p.id })} />;
          })}
        </div>
        <p className="small soft">Tap a family to see how it adds up.</p>
      </section>
      {moves && (
        <Section title="Who pays whom">
          {list.length ? (
            <div className="card">
              {list.map((m) => (
                <Row key={m.from + m.to} low title={`${named(book, m.from, me)} pays ${named(book, m.to, me)}`} end={<b className="num">{rs(m.amount)}</b>} />
              ))}
            </div>
          ) : (
            <p className="soft">Nobody owes anybody.</p>
          )}
        </Section>
      )}
    </>
  );
}

const paidAndShare = (x: Sums) => {
  const put = x.balance + x.share;
  return put ? `${put < 0 ? `Holds ${rs(-put)}` : `Paid ${rs(put)}`}, share ${rs(x.share)}` : `Share ${rs(x.share)}`;
};

/** One family's balance, line by line. */
export function SumUp({ book, id }: { book: SharedBook; id: string }) {
  const x = balances(book).get(id)!;
  const { shares, moved } = addsUp(book, id);
  const lines = (list: SumLine[]) => (
    <div className="card">
      {list.map((l, i) => (
        <Row key={i} title={l.title} sub={l.how} end={<b className="num">{rs(l.amount)}</b>} />
      ))}
    </div>
  );
  return (
    <>
      <section className={`hero${x.balance < 0 ? " warn" : ""}`}>
        <h2>{x.balance < 0 ? `Owes ${rs(-x.balance)}` : x.balance > 0 ? `Gets back ${rs(x.balance)}` : "All square"}</h2>
        <p>{paidAndShare(x)}</p>
      </section>
      <Section title={`Share, ${rs(x.share)}`}>{shares.length ? lines(shares) : <p className="soft">Not in anything that’s been paid.</p>}</Section>
      {moved.length > 0 && <Section title={`${rs(x.paid)} of bills paid, and money sent`}>{lines(moved)}</Section>}
    </>
  );
}

function Advances({ book, me }: { book: SharedBook; me: string | null }) {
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
                title={named(book, p.id, me)}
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

/** `e.as` decides what they can do: the host everything, a friend what they added. */
export function CostDetail({ e, book, x, open, put, done }: { e: AppEvent; book: SharedBook; x: SharedExpense; open: Open; put: (e: AppEvent | null | undefined) => void; done: (e: AppEvent | null, text: string) => void }) {
  const host = e.as === "host";
  const me = host ? (book.people.find((p) => p.host)?.id ?? null) : (e.costs?.me ?? null);
  const hostName = host ? "You" : e.hostName;
  const who = (id: string) => (id === me ? "You" : (book.people.find((p) => p.id === id)?.name ?? "Someone"));
  const left = dueOf(x);
  const per = perHead(x.split, x.amount, x.shares);
  const adder = x.addedBy ? who(x.addedBy) : hostName;
  const may = host ? e.costs?.is === "shared" && !!e.costs.edit : !!e.costs?.canAdd && canChange(x, me);
  const [sure, setSure] = useState(false);
  const { busy, error, send } = useSaving(e.slug, put);
  const remove = async () => {
    const c: AppChange = { do: host ? "cost-delete" : "my-cost-delete", id: x.id, version: x.version };
    const r = await send(c);
    setSure(false);
    if (r.ok) done(r.event, `${x.title} deleted.`);
  };
  return (
    <>
      <section>
        <p className="amount num">{rs(x.amount)}</p>
        <p className="soft">
          {x.payments.length === 1 && !left
            ? `${who(x.payments[0].by)} paid on ${dayMonth(x.payments[0].paidOn)}. `
            : x.payments.map((p) => `${who(p.by)} paid ${rs(p.amount)} on ${dayMonth(p.paidOn)}. `).join("")}
          {book.splitting && `${HOW[x.split]}${per ? `, ${per.each} each` : ""}.`}
        </p>
        {left > 0 && <p className="owes">{rs(left)} is still to be paid{x.dueDate ? `, by ${dayMonth(x.dueDate)}` : ""}.</p>}
      </section>
      {book.splitting && x.shares.length > 0 && (
        <Section title="Who shares it">
          <div className="card">
            {x.shares.map((s) => (
              <Row
                key={s.person}
                low
                title={named(book, s.person, me)}
                sub={[x.split === "size" ? many(s.weight, "person", "people") : x.split === "veg" ? `${s.weight} non-veg` : null, s.set ? `Set by ${host ? "you" : mid(hostName)}` : null].filter(Boolean).join(" · ")}
                end={<b className="num">{rs(s.share)}</b>}
              />
            ))}
          </div>
        </Section>
      )}
      <BillSection slug={e.slug} x={x} own={may} host={host} put={put} />
      {(x.vendor || x.notes) && (
        <Section title="Details">
          <div className="card">
            {x.vendor && <Row low title={x.vendor} sub="Paid to" />}
            {x.notes && <Row low title={x.notes} sub="Notes" />}
          </div>
        </Section>
      )}
      <p className="small soft">
        Added by {adder === "You" ? "you" : mid(adder)}.{" "}
        {host
          ? may && "As the organiser you can change everything."
          : may
            ? null
            : x.addedBy === me && e.costs?.canAdd
              ? `Only ${mid(hostName)} can change this, because ${mid(hostName)} has changed how it was paid or split.`
              : `${e.costs?.canAdd ? "You can change only what you added. " : ""}${hostName}, the organiser, can change everything.`}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {!may && !host && (
        <p>
          <a className="btn line" href={chatLink(e.form?.contactPhone ?? null, `Hi ${hostName}, about ${x.title} (${rs(x.amount)}) for ${e.name}: `)}>
            <MessageCircle size={20} aria-hidden /> Ask {mid(hostName)} on WhatsApp
          </a>
        </p>
      )}
      {may &&
        (sure ? (
          <Sure title={`Delete ${x.title}?`} text={`${x.payments.length ? "Its payments go too. " : ""}${book.splitting && x.split !== "none" ? "Everyone’s share is worked out again, and Changes will say that you deleted it." : ""}`} keep="Keep it" yes={busy ? "Deleting" : "Delete it"} busy={busy} onKeep={() => setSure(false)} onYes={remove} />
        ) : (
          <div className={host ? undefined : "acts"}>
            {!host && <button type="button" className="btn line" onClick={() => open({ is: "my-cost", x })}>Change it</button>}
            <button type="button" className={`btn text bad${host ? " start" : ""}`} onClick={() => setSure(true)}>
              <Trash2 size={20} aria-hidden /> Delete expense
            </button>
          </div>
        ))}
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
