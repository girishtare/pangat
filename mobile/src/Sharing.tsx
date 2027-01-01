import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AppHostEvent, AppSharer, AppSharing } from "@lib/appApi";
import { formatRupees as rs } from "@lib/expenses";
import { balances, dropOut, expensesWith, hasMoney, MAX_FAMILY, paidOf, sharesOf, type Family, type OutPick, type SharedBook } from "@lib/sharedExpenses";
import { useSaving } from "./api";
import type { Detail } from "./EventPages";
import { phone, START } from "./EditFamily";
import { asksVeg } from "./families";
import type { FormPage } from "./Reply";
import { Box, Count, Head, many, Section, Stepper, Sure } from "./ui";

// Who shares the cost, and what happens when someone can't come after paying.

type Shared = Extract<NonNullable<AppHostEvent["costs"]>, { is: "shared" }>;
type Props = FormPage & { e: AppHostEvent };

interface Person extends AppSharing {
  key: string;
  id?: string;
  householdId?: string;
  mobile?: string;
  name: string;
  sub: string;
  host: boolean;
  out: boolean;
  /** Their non-veg count comes from their reply. */
  replied: boolean;
  /** As the website had them; null for someone typed in here. */
  was: AppSharing | null;
}

function startRows(book: SharedBook, families: Family[]): Person[] {
  const known = new Set(book.people.map((p) => p.householdId));
  // The first time, everyone who said yes is ticked.
  const first = book.people.every((p) => p.host);
  const reply = (f: Family) => (f.coming ? "Coming" : "Can’t come");
  return [
    ...book.people.map((p): Person => {
      const f = families.find((x) => x.id === p.householdId);
      const was = { size: p.size, nonveg: p.nonveg, sharing: p.sharing };
      return { ...was, was, key: p.id, id: p.id, name: p.host && p.name !== "You" ? `${p.name} (you)` : p.name, host: p.host, out: p.out, replied: !!f?.coming, sub: p.host ? "Organiser" : p.out ? "Dropped out" : f ? reply(f) : p.contactId ? "From contacts" : "Added by you" };
    }),
    ...families
      .filter((f) => !known.has(f.id))
      .map((f): Person => ({ key: f.id, householdId: f.id, name: f.name, host: false, out: false, replied: f.coming, sub: reply(f), size: f.size, nonveg: f.nonveg, sharing: first && f.coming, was: { size: f.size, nonveg: f.nonveg, sharing: false } })),
  ];
}

const touched = (r: Person) => !r.was || r.size !== r.was.size || r.nonveg !== r.was.nonveg || r.sharing !== r.was.sharing;
const sent = ({ id, householdId, name, mobile, size, nonveg, sharing, was }: Person): AppSharer => ({ ...(id ? { id } : householdId ? { householdId } : { name, mobile }), size, nonveg, sharing, was });

export function Sharing({ e, back, put, done, open }: Props & { open: (d: Detail) => void }) {
  const costs = e.costs as Shared;
  // As it was when this opened: a refresh meanwhile doesn't undo ticks.
  const [book, setBook] = useState(costs.book);
  const [families, setFamilies] = useState(costs.edit!.families);
  const [rows, setRows] = useState(() => startRows(book, families));
  const old = book.expenses.filter((x) => x.split === "none");
  const [shareOld, setShareOld] = useState(book.people.every((p) => p.host));
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState(false);
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const veg = asksVeg(e);
  const on = rows.filter((r) => r.sharing);
  const edited = rows.filter(touched);
  const set = (key: string, p: Partial<Person>) => (setError(null), setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r))));

  const save = async (then: (event: Parameters<FormPage["put"]>[0]) => void) => {
    if (!edited.length && book.splitting) return then(null);
    const r = await send({ do: "sharers", start: !book.splitting, shareOld, rows: edited.map(sent) });
    if (r.ok) return then(r.event);
    const now = r.changed && r.event?.as === "host" && r.event.costs?.is === "shared" ? r.event.costs : null;
    if (!now?.edit) return;
    setBook(now.book);
    setFamilies(now.edit.families);
    setRows(startRows(now.book, now.edit.families));
  };
  const submit = () =>
    save((event) => (!edited.length && book.splitting ? back() : done(event ?? null, book.splitting ? "Who’s sharing is saved." : `The cost is now split between ${many(on.length, "family", "families")}.`)));
  const cantCome = (r: Person) =>
    save((event) => {
      if (event) put(event);
      open({ is: "out", id: r.id! });
    });
  const stop = async () => {
    const r = await send({ do: "stop-splitting" });
    setStopping(false);
    if (r.ok) done(r.event, "Splitting is off. Your expenses are all still here.");
  };

  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), submit())}>
      <Head title={book.splitting ? "Who’s sharing" : "Split the cost"} back={back} />
      <main>
        <p className="soft">Families who said yes are ticked. Family sizes come from their replies.</p>
        <div className="card">
          {rows.map((r) => {
            const money = book.splitting && !r.host && !r.out && !!r.id && hasMoney(book, r.id);
            const inside = r.id && !r.host && book.splitting ? expensesWith(book, r.id) : 0;
            return (
              <div key={r.key} className="lined">
                <div className="row low sharer">
                  <label className="tick">
                    <input type="checkbox" checked={r.sharing} disabled={r.host || money} onChange={() => set(r.key, { sharing: !r.sharing })} />
                    <span className="grow">
                      {r.name}
                      <span className="small soft" style={{ display: "block" }}>{[r.sub, inside > 0 && `in ${many(inside, "expense", "expenses")}`].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                  {(money || r.sharing) && (
                    <span className="part">
                      {money && (
                        <button type="button" className="btn text" disabled={busy} aria-label={`${r.name} can’t come any more`} onClick={() => cantCome(r)}>
                          Can’t come
                        </button>
                      )}
                      {r.sharing && <Count name={`People in ${r.name}’s family`} value={r.size} min={1} max={MAX_FAMILY} change={(size) => set(r.key, { size, nonveg: r.replied ? r.nonveg : Math.min(size, r.nonveg) })} />}
                    </span>
                  )}
                </div>
                {/* A reply says how many eat non-veg; for anyone without one, the host does. */}
                {r.sharing && veg && !r.replied && <Stepper label={<span className="small soft">of them eat non-veg</span>} value={r.nonveg} max={r.size} change={(nonveg) => set(r.key, { nonveg })} less={`One fewer eats non-veg in ${r.name}’s family`} more={`One more eats non-veg in ${r.name}’s family`} />}
              </div>
            );
          })}
        </div>
        {book.splitting && <p className="small soft">Someone with money in it can’t be unticked. Tap Can’t come instead, and you decide what happens to their money.</p>}
        {!rows.some((r) => r.householdId || !r.host) && <p>Nobody has replied yet. Families appear here once they do, or you can add people yourself.</p>}
        {adding ? (
          <Someone rows={rows} add={(r) => (setRows([...rows, r]), setAdding(false), setError(null))} close={() => setAdding(false)} />
        ) : (
          <button type="button" className="btn text start" onClick={() => setAdding(true)}>
            <Plus size={20} aria-hidden /> Add someone who shares the cost only
          </button>
        )}
        {!book.splitting && old.length > 0 && (
          <div className="card">
            <label className="row tick">
              <input type="checkbox" checked={shareOld} onChange={() => setShareOld(!shareOld)} />
              <span className="grow">Share the {many(old.length, "expense", "expenses")} already here ({rs(old.reduce((s, x) => s + x.amount, 0))})</span>
            </label>
          </div>
        )}
        {book.splitting &&
          (stopping ? (
            <Sure title="Stop splitting this event’s costs?" text="Expenses, payments and shares are all kept. Turn it on again and everything comes back as it was." keep="Keep splitting" yes={busy ? "Stopping" : "Stop splitting"} busy={busy} onKeep={() => setStopping(false)} onYes={stop} />
          ) : (
            <button type="button" className="btn text bad start" onClick={() => setStopping(true)}>
              Stop splitting the cost
            </button>
          ))}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sumline" role="status">
          {many(on.length, "family", "families")}, {many(on.reduce((s, r) => s + r.size, 0), "person", "people")}
        </p>
        <button className="btn" disabled={busy || adding || (!book.splitting && on.length < 2)}>
          {busy ? "Saving" : book.splitting ? "Save" : "Start splitting"}
        </button>
      </div>
    </form>
  );
}

function Someone({ rows, add, close }: { rows: Person[]; add: (r: Person) => void; close: () => void }) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState(START);
  const [size, setSize] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const go = () => {
    const typed = name.replace(/\s+/g, " ").trim();
    if (!typed) return setProblem("Type a name.");
    if (rows.some((r) => r.name.toLowerCase() === typed.toLowerCase())) return setProblem(`${typed} is already on this list.`);
    add({ key: `new-${typed}`, name: typed, mobile: phone(mobile), host: false, out: false, replied: false, sub: "Added by you", size, nonveg: 0, sharing: true, was: null });
  };
  return (
    <div className="card pad stack" role="group" aria-label="Add someone">
      <Box label="Name">
        <input className="field" maxLength={120} autoCapitalize="words" autoComplete="off" value={name} onChange={(x) => (setName(x.target.value), setProblem(null))} onKeyDown={(x) => x.key === "Enter" && (x.preventDefault(), go())} />
      </Box>
      <Box label="Mobile (optional)">
        <input className="field" type="tel" maxLength={24} autoComplete="off" value={mobile} onChange={(x) => setMobile(x.target.value)} onKeyDown={(x) => x.key === "Enter" && (x.preventDefault(), go())} />
      </Box>
      <Stepper label="How many people?" value={size} min={1} max={MAX_FAMILY} change={setSize} />
      <p className="small soft">They share the cost only. This doesn’t invite them to the event.</p>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="acts">
        <button type="button" className="btn line" onClick={close}>Cancel</button>
        <button type="button" className="btn tonal" onClick={go}>Add them</button>
      </div>
    </div>
  );
}

/** Someone can't come after money was involved. The host decides each time; nothing is picked for them (owner, 31 Dec). */
export function Out({ e, id, back, put, done }: Props & { id: string }) {
  const { book } = e.costs as Shared;
  const person = book.people.find((p) => p.id === id);
  const put_ = person ? balances(book).get(id)!.put : 0;
  const mine = sharesOf(book, id);
  const [pick, setPick] = useState<OutPick | null>(null);
  // To start with, the bills with money paid on them.
  const [still, setStill] = useState(() => mine.filter((m) => paidOf(m.expense) > 0).map((m) => m.expense.id));
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const name = person?.name ?? "They";
  const ways: [OutPick, string, string][] = [
    ["back", put_ > 0 ? "Give it all back" : "They pay nothing", "Everyone else covers their share."],
    ...(put_ > 0 ? ([["keep", "Keep it towards the costs", "It comes off what everyone else has to cover."]] as [OutPick, string, string][]) : []),
    ["some", "They still pay for some bills", "You tick which ones, such as a venue already booked."],
  ];
  const share = pick ? dropOut(book, id, pick, still, put_).share : 0;
  const all = mine.reduce((s, m) => s + m.share, 0);
  const save = async () => {
    if (!pick) return setError("Choose one first.");
    const r = await send({ do: "take-out", person: id, pick, still, put: put_, share });
    if (r.ok) done(r.event, `${name} is out. Everyone’s share is worked out again.`, 2);
  };
  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), save())}>
      <Head title={`${name} can’t come`} back={back} />
      <main>
        {!person || person.out ? (
          <p>{name} {person ? "has" : "have"} been taken out already.</p>
        ) : (
          <>
            <p>{put_ > 0 ? `${name} has put in ${rs(put_)}. You decide what happens to it.` : `${name} hasn’t put any money in.`}</p>
            <div className="card" role="radiogroup" aria-label="What happens to their money">
              {ways.map(([key, label, sub]) => (
                <label key={key} className="row tick">
                  <input type="radio" name="way" checked={pick === key} onChange={() => (setPick(key), setError(null))} />
                  <span className="grow">
                    {label}
                    <span className="small soft" style={{ display: "block" }}>{sub}</span>
                  </span>
                </label>
              ))}
            </div>
            {pick === "some" && (
              <Section title="What they still pay for">
                {mine.length ? (
                  <div className="card">
                    {mine.map(({ expense: x, share: s }) => (
                      <label key={x.id} className="row tick">
                        <input type="checkbox" checked={still.includes(x.id)} onChange={() => (setError(null), setStill(still.includes(x.id) ? still.filter((q) => q !== x.id) : [...still, x.id]))} />
                        <span className="grow">
                          {x.title}
                          <span className="small soft" style={{ display: "block" }}>{paidOf(x) >= x.amount ? "Paid" : paidOf(x) ? "Part paid" : "Nothing paid yet"}</span>
                        </span>
                        <b className="num">{rs(s)}</b>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="soft">{name} isn’t in any expense yet.</p>
                )}
              </Section>
            )}
            {pick && (
              <div role="status" className="note good block">
                <b>{put_ > share ? `You give ${name} back ${rs(put_ - share)}` : put_ < share ? `${name} still owes ${rs(share - put_)}` : "Nothing to give back or collect"}</b>
                <p>{all > share ? `Everyone else covers ${rs(all - share)} between them.` : all < share ? `Everyone else pays ${rs(share - all)} less between them.` : "Nobody else’s share changes."}</p>
              </div>
            )}
          </>
        )}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy || !person || person.out}>
          {busy ? "Saving" : "Take them out"}
        </button>
      </div>
    </form>
  );
}
