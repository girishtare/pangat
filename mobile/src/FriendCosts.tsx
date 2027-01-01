import { Camera, MessageCircle, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { AppGuestEvent } from "@lib/appApi";
import { formatRupees as rs } from "@lib/expenses";
import { MAX_FRIEND_TITLE, mid } from "@lib/friends";
import { advanceFrom, askOf, balances, chatLink, draftShares, keptChanges, shareProblem, shareSummary, whoPaysWhom, wholeRupees, type SharedExpense } from "@lib/sharedExpenses";
import { dayMonth } from "@lib/when";
import { sendBill, useSaving } from "./api";
import { PickBill, WaitingBill, type Chosen } from "./Bill";
import type { Act, Detail } from "./EventPages";
import { Claims, Friends, UpiBox } from "./Money";
import type { FormPage } from "./Reply";
import { Box, Chips, Clash, Head, many, Section } from "./ui";

// The costs as a signed-in friend sees them, paying, and adding what they paid.

type Kind = "settle" | "advance";

/** What this family has to send now, and to whom. */
function toPay(e: AppGuestEvent): { to: string; amount: number; kind: Kind }[] {
  const { book, me, advances } = e.costs!;
  const self = book.people.find((p) => p.id === me);
  if (!self || !book.splitting) return [];
  if (!advances) return whoPaysWhom(balances(book)).filter((t) => t.from === self.id).map(({ to, amount }) => ({ to, amount, kind: "settle" }));
  const host = book.people.find((p) => p.host);
  const left = book.ask ? askOf(book.ask, self) - advanceFrom(book, self.id) : 0;
  return host && left > 0 ? [{ to: host.id, amount: left, kind: "advance" }] : [];
}

export function GuestCosts({ e, open, act }: { e: AppGuestEvent; open: (d: Detail) => void; act: Act }) {
  const { book, me, advances, canAdd } = e.costs!;
  if (!book.splitting) {
    return (
      <div className="hero">
        <h2>No costs to share yet</h2>
        <p>{e.hostName} hasn’t split the costs yet. When they do, you’ll see every expense here, and who owes whom.</p>
      </div>
    );
  }
  const host = mid(e.hostName);
  const self = book.people.find((p) => p.id === me);
  const mine = self && balances(book).get(self.id)!;
  const ask = book.ask;
  const asked = ask && self ? askOf(ask, self) : 0;
  const sent = self ? advanceFrom(book, self.id) : 0;
  const due = toPay(e);
  const waiting = book.claims.filter((c) => c.from === me);
  const unpaid = due.filter((t) => !waiting.some((c) => c.to === t.to && c.kind === t.kind));
  const nameOf = (id: string) => book.people.find((p) => p.id === id)?.name ?? "Someone";
  const put = mine ? mine.balance + mine.share : 0;
  const title = !mine
    ? "What it cost"
    : advances
      ? asked > sent ? `Please send ${host} ${rs(asked - sent)}` : sent ? `You’ve sent ${rs(sent)}` : "Nothing to send yet"
      : mine.balance < 0 ? `You owe ${rs(-mine.balance)}` : mine.balance > 0 ? `You get back ${rs(mine.balance)}` : "You’re all square";
  const line = !mine
    ? `You’re not sharing these costs, so you can look but not add. Ask ${host} to add you if that’s wrong.`
    : advances
      ? asked > sent
        ? [
            ask!.by || ask!.why ? `${[ask!.by && `By ${dayMonth(ask!.by)}`, ask!.why].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}.` : "",
            ask!.mode === "person" && `${rs(ask!.rate ?? 0)} a person, and there ${self!.size === 1 ? "is 1" : `are ${self!.size}`} of you.`,
          ].filter(Boolean).join(" ")
        : "Settling up starts after the event."
      : `${put >= 0 ? `You’ve paid ${rs(put)}` : `You’ve been sent ${rs(-put)}`}. Your share is ${rs(mine.share)}.`;
  return (
    <>
      <section className={`hero${unpaid.length ? " warn" : ""}`}>
        <h2>{title}</h2>
        <p>{line}</p>
        {unpaid.length > 0 && (
          <div className="acts" style={{ paddingTop: 16 }}>
            {unpaid.map((t) => (
              <button key={t.to} type="button" className="btn" onClick={() => open({ is: "pay", to: t.to, kind: t.kind })}>
                Pay {mid(nameOf(t.to))} {rs(t.amount)}
              </button>
            ))}
          </div>
        )}
      </section>
      <Claims book={book} me={me} act={act} />
      {waiting.map((c) => (
        <div key={c.id} className="card pad">
          <p>
            You marked {rs(c.amount)} as paid. {nameOf(c.to)} checks that it arrived, then everyone’s balances change.
          </p>
          <button type="button" className="btn text start" disabled={act.busy} onClick={() => act.run({ do: "i-paid-undo", id: c.id }, "Taken back. It still says you have to pay.")}>
            I haven’t paid yet, undo
          </button>
        </div>
      ))}
      <Friends book={book} me={me} advances={advances} hostName={e.hostName} open={open} />
      {mine && !advances && (mine.balance > 0 || self?.upi) && <UpiBox key={self?.upi ?? ""} saved={self?.upi ?? null} act={act} />}
      <p className="small soft">Everyone who can see this event sees this page.</p>
      {canAdd && self?.sharing && (
        <button type="button" className="fab" onClick={() => open({ is: "my-cost" })}>
          <Plus size={24} aria-hidden /> Add what you paid
        </button>
      )}
    </>
  );
}

/* ---------- Paying someone ---------- */

/** Only something that looks like one becomes a link to a UPI app. */
const isUpi = (id: string) => /^[\w.-]{2,}@[a-z][\w.-]*$/i.test(id.trim());
const upiLink = (id: string, name: string, amount: number, event: string) =>
  `upi://pay?${Object.entries({ pa: id.trim(), pn: name, am: (amount / 100).toFixed(2), cu: "INR", tn: event.slice(0, 50) }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;

export function Pay({ e, to, kind, back, put, done }: FormPage & { e: AppGuestEvent; to: string; kind: Kind }) {
  const { book } = e.costs!;
  const t = toPay(e).find((x) => x.to === to && x.kind === kind);
  const person = book.people.find((p) => p.id === to);
  const name = mid(person?.name ?? "them");
  const upi = person?.upi ?? null;
  const phone = person?.host ? (e.form?.contactPhone ?? null) : null;
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const { busy, error, send } = useSaving(e.slug, put);
  const paid = async (method: "upi" | "cash") => {
    const r = await send({ do: "i-paid", to, amount: t!.amount, kind, method });
    if (r.ok) done(r.event, `Marked as paid. ${person?.name ?? "They"} will see it.`);
  };
  return (
    <div className="page">
      <Head title={`Pay ${name}`} back={back} />
      <main>
        {!t ? (
          <p>There’s nothing to pay {name} now.</p>
        ) : (
          <>
            <div className="figure">
              <p className="num">{rs(t.amount)}</p>
              <p className="soft">{kind === "advance" ? "In advance, for" : "For"} {e.name}</p>
            </div>
            {upi ? (
              <>
                <div className="card">
                  <div className="row">
                    <span className="grow">
                      <span className="small soft" style={{ display: "block" }}>{person!.name}’s UPI ID</span>
                      <b>{upi}</b>
                    </span>
                    <button type="button" className="btn text" onClick={() => navigator.clipboard.writeText(upi).then(() => setCopied("yes"), () => setCopied("no"))}>
                      {copied === "yes" ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                {copied === "no" && <p role="status" className="small">It couldn’t be copied. Press and hold the ID to copy it.</p>}
                {isUpi(upi) && (
                  <div>
                    <a className="btn wide" href={upiLink(upi, person!.name, t.amount, e.name)}>
                      Pay with a UPI app
                    </a>
                    <p className="hint">If nothing opens, copy the UPI ID and pay from your UPI app.</p>
                  </div>
                )}
              </>
            ) : (
              <div className="card pad">
                <p>{person?.name} hasn’t added a UPI ID here. Ask them how they’d like to be paid.</p>
                <p style={{ paddingTop: 12 }}>
                  <a className="btn line" href={chatLink(phone, `Hi ${person?.host ? e.hostName : person?.name}, I owe you ${rs(t.amount)} for ${e.name}. What’s your UPI ID?`)}>
                    <MessageCircle size={20} aria-hidden /> Ask on WhatsApp
                  </a>
                </p>
              </div>
            )}
            <Section title="Once you’ve paid">
              {error && <p className="error" role="alert">{error}</p>}
              <div className="acts">
                <button type="button" className={`btn ${upi ? "line" : ""}`} disabled={busy} onClick={() => paid("upi")}>
                  I’ve paid by UPI
                </button>
                <button type="button" className="btn line" disabled={busy} onClick={() => paid("cash")}>
                  I’ve paid in cash
                </button>
              </div>
            </Section>
            <p className="small soft">{person?.name} checks that it arrived, then everyone’s balances change. Pangat never holds your money: you pay each other directly.</p>
          </>
        )}
      </main>
    </div>
  );
}

/* ---------- Adding what they paid ---------- */

export function MyCost({ x, ...page }: FormPage & { e: AppGuestEvent; x?: SharedExpense }) {
  const [from, setFrom] = useState({ x, turn: 0 });
  return <MyFields key={from.turn} {...page} x={from.x} restart={(now) => setFrom({ x: now, turn: from.turn + 1 })} />;
}

function MyFields({ e, x, back, put, done, restart }: FormPage & { e: AppGuestEvent; x?: SharedExpense; restart: (x: SharedExpense) => void }) {
  const [book, setBook] = useState(e.costs!.book);
  const me = e.costs!.me;
  const host = mid(e.hostName);
  // Everyone sharing now, and anyone already in this one.
  const people = book.people.filter((p) => p.sharing || x?.shares.some((s) => s.person === p.id));
  const [title, setTitle] = useState(x?.title ?? "");
  const [amount, setAmount] = useState(x ? String(x.amount / 100) : "");
  const [split, setSplit] = useState<"size" | "equal">(x?.split === "equal" ? "equal" : "size");
  const [out, setOut] = useState<string[]>(() => (x ? people.filter((p) => !x.shares.some((s) => s.person === p.id)).map((p) => p.id) : []));
  const [bill, setBill] = useState<Chosen | null>(null);
  const [billProblem, setBillProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(x?.version ?? 0);
  const [theirs, setTheirs] = useState<SharedExpense | null>(null);
  const again = useRef(false);
  const { busy, setBusy, error, setError, send } = useSaving(e.slug, put);

  const who = people.filter((p) => !out.includes(p.id)).map((p) => p.id);
  const paise = wholeRupees(amount);
  // What the host changed on it stays: only the host can change that.
  const kept = keptChanges(split, x);
  const shares = draftShares({ split, who, ...kept, exact: {} }, paise ?? 0, book.people);
  const wrong = paise && who.length ? shareProblem(split, paise, shares) : null;
  const isSet = (id: string) => !!x?.shares.some((s) => s.person === id && s.set);
  const anySet = !!x?.shares.some((s) => s.set);
  const pickBill = (b: Chosen | string) => (typeof b === "string" ? setBillProblem(b) : (setBillProblem(null), setBill(b)));

  const save = async (over = version) => {
    if (!title.trim()) return setError("Say what it was for.");
    if (!paise) return setError("Type the amount in whole rupees.");
    if (!who.length) return setError("Tick at least one family.");
    if (wrong) return setError(`${wrong} Ask ${host}, who set some of the shares.`);
    setTheirs(null);
    const r = await send({ do: "my-cost", ...(again.current && { again: true }), cost: { id: x?.id ?? null, version: over, title, amount, split, who } });
    if (!r.ok) {
      if (r.lost) again.current = true;
      if (!r.changed || r.event?.as !== "guest" || !r.event.costs) return;
      const now = r.event.costs.book;
      setBook(now);
      if (!x) return;
      const mine = now.expenses.find((q) => q.id === x.id);
      if (!mine) return setError("This expense was deleted while you had it open. Nothing was saved.");
      if (mine.version !== over) setTheirs(mine);
      return;
    }
    let event = r.event;
    let said = `${title.trim()} ${x ? "saved" : "added"}. Everyone can see it.`;
    if (bill && r.id) {
      setBusy(true);
      const gone = await sendBill(e.slug, r.id, bill.file);
      if (gone.ok) event = gone.event;
      else said = `${title.trim()} is ${x ? "saved" : "added"}, but the bill isn’t. Open it to add the bill again.`;
    }
    done(event, said);
  };

  return (
    <form className="page" noValidate onSubmit={(q: FormEvent) => (q.preventDefault(), save())}>
      <Head
        title={x ? "Change this expense" : "What did you pay for?"}
        back={back}
        right={
          <PickBill camera className="icon" label="Take a photo of the bill" pick={pickBill}>
            <Camera size={24} aria-hidden />
          </PickBill>
        }
      />
      <main>
        <Box label="What was it for?">
          <input className="field" name="title" value={title} maxLength={MAX_FRIEND_TITLE} autoComplete="off" autoCapitalize="sentences" onChange={(q) => (setError(null), setTitle(q.target.value))} />
        </Box>
        <Box label="Amount (₹)" hint="It counts as paid by your family.">
          <input className="field" name="amount" inputMode="numeric" value={amount} autoComplete="off" onChange={(q) => (setError(null), setAmount(q.target.value))} />
        </Box>
        <Section title="Who shares it?">
          {anySet ? <p className="small soft">{e.hostName} has set some of the shares, so only {host} can change how it’s split.</p> : <Chips label="Who shares it?" items={[["size", "Equally per person"], ["equal", "Equally per family"]]} current={split} pick={(k) => (setError(null), setSplit(k))} />}
          <div className="card">
            {people.map((p) => {
              const at = who.indexOf(p.id);
              return (
                <label key={p.id} className="row tick">
                  <input type="checkbox" checked={at >= 0} disabled={isSet(p.id)} onChange={() => (setError(null), setOut(at >= 0 ? [...out, p.id] : out.filter((i) => i !== p.id)))} />
                  <span className="grow">
                    {p.id === me ? `${p.name} (you)` : p.name}
                    <span className="small soft" style={{ display: "block" }}>{[many((split === "size" && kept.heads[p.id]) || p.size, "person", "people"), isSet(p.id) && `Set by ${host}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  {at >= 0 && !!paise && <b className="num">{rs(shares[at].share)}</b>}
                </label>
              );
            })}
          </div>
        </Section>
        <WaitingBill bill={bill} problem={billProblem} has={!!x?.billPath} set={setBill} pick={pickBill} />
        <p className="small soft">Everyone who can see this event sees it. You can change or remove it later. Is a number of people wrong? Ask {host}, who can change it.</p>
      </main>
      <div className="foot">
        {error ? <p className="error" role="alert">{error}</p> : !!paise && who.length > 0 && <p role="status" className={wrong ? "error" : "sumline"}>{wrong ?? shareSummary(split, paise, shares)}</p>}
        {theirs ? (
          <Clash busy={busy} theirs={() => restart(theirs)} mine={() => (setVersion(theirs.version), save(theirs.version))} />
        ) : (
          <button className="btn" disabled={busy}>
            {busy ? "Saving" : x ? "Save changes" : "Add it"}
          </button>
        )}
      </div>
    </form>
  );
}
