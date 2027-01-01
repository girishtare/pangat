import { BedDouble, Check, ChevronRight, Plus, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AppHostEvent } from "@lib/appApi";
import { formatRupees as rs } from "@lib/expenses";
import { forecast } from "@lib/forecast";
import { formatDay } from "@lib/i18n";
import { partyHeadline, waitingFamilies } from "@lib/party";
import { balances } from "@lib/sharedExpenses";
import { factsFor, scopesFor, SIDE_POSSESSIVE, type Scope } from "@lib/sides";
import { nightCounts, tripHeadline, tripRange } from "@lib/trip";
import { shortWhen } from "@lib/when";
import type { Detail } from "./EventPages";
import { dueOf } from "./sums";
import { Avatar, Chips, many, n, Row, Section } from "./ui";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const SHOWN = 10;

export default function HostHome({ e, open, pick }: { e: AppHostEvent; open: (d: Detail) => void; pick: (t: "guests" | "money") => void }) {
  const wedding = e.kind === "wedding";
  const trip = e.kind === "trip";
  const scopes: Scope[] = wedding ? scopesFor(e.side, e.facts) : ["both"];
  const [wanted, setScope] = useState<Scope>(scopes[0]);
  const scope = scopes.includes(wanted) ? wanted : scopes[0];
  const facts = wedding ? factsFor(scope, e.facts) : e.facts;
  const here = new Set(facts.map((f) => f.householdId));
  const families = scope === "both" ? e.families : e.families.filter((f) => here.has(f.id));
  const rates = { yesShowRate: e.yesShowRate, pendingShowRate: e.pendingShowRate };
  const per = e.functions.map((fn) => ({ fn, f: forecast(facts.filter((x) => x.functionId === fn.id), rates) }));
  const over = e.functions.length > 0 && Date.now() > Math.max(...e.functions.map((f) => Date.parse(f.startsAt))) + 12 * 3600_000;
  const closed = Date.now() > Date.parse(e.cutoffAt);
  const replies = `Replies ${closed ? "closed" : "close"} on ${formatDay(e.cutoffAt, "en")}.`;

  if (!e.families.length && e.edit && per.length) return <NewHome e={e} open={open} />;
  if (!e.families.length || !per.length) {
    return (
      <div className="hero">
        <h2>Nobody on the list yet</h2>
        <p>{e.edit ? "Add your guests" : "Add your guests on the website"}. Your headcount fills up here as they reply.</p>
        {e.edit && (
          <p style={{ paddingTop: 16 }}>
            <button type="button" className="btn" onClick={() => open({ is: "add" })}>
              Add a family
            </button>
          </p>
        )}
      </div>
    );
  }

  const main = per.find(({ fn }) => wedding && /^wedding$/i.test(fn.name.trim()));
  const title = trip
    ? tripHeadline(per.map(({ fn, f }) => ({ startsAt: fn.startsAt, expected: f.expected })), over)
    : // A wedding speaks of the wedding itself, else its biggest function, as on the website.
      partyHeadline((main ? [main] : per).map(({ fn, f }) => ({ name: fn.name, catered: wedding ? !main : fn.catered, expected: f.expected })), over);
  const single = per.length === 1 ? per[0] : null;
  const waiting = waitingFamilies(families.map((f) => ({ ...f, groupId: null })), null);
  const food = (fn: (typeof per)[number]["fn"], veg: number, nonveg: number) => (!fn.catered ? null : fn.vegOnly ? "all veg" : `${n(veg)} veg, ${n(nonveg)} non-veg`);

  return (
    <>
      {scopes.length > 1 && <Chips label="Side" items={scopes.map((s) => [s, s === "both" ? "Both sides" : SIDE_POSSESSIVE[s]])} current={scope} pick={setScope} />}
      <section className="hero">
        <h2>{title}</h2>
        <p>{single ? [shortWhen(single.fn.startsAt), single.fn.venue].filter(Boolean).join(", ") : trip ? `Your fullest day. ${replies}` : replies}</p>
        {single && (
          <div className="stats">
            <Stat v={single.f.confirmedHeads} label="said yes" />
            {single.fn.catered && !single.fn.vegOnly && <Stat v={single.f.nonveg} label="non-veg" />}
            {single.fn.catered && !single.fn.vegOnly && <Stat v={single.f.veg} label="veg" />}
            <Stat v={single.f.noHouseholds} label={single.f.noHouseholds === 1 ? "family can’t come" : "families can’t come"} />
          </div>
        )}
      </section>

      {!single && (
        <Section title={trip ? "Each day" : "Each function"}>
          <div className="card">
            {per.map(({ fn, f }) => (
              <Row
                key={fn.id}
                title={trip && fn.plan ? fn.plan : fn.name}
                sub={[trip ? (fn.plan ? fn.name : null) : shortWhen(fn.startsAt), `${n(f.confirmedHeads)} said yes${f.confirmedHeads && food(fn, f.veg, f.nonveg) ? `: ${food(fn, f.veg, f.nonveg)}` : ""}`].filter(Boolean).join(" · ")}
                end={
                  <>
                    <b className="num">{n(f.expected)}</b>
                    <small className="soft">expected</small>
                  </>
                }
              />
            ))}
          </div>
        </Section>
      )}

      {trip && per.length > 1 && (
        <Section title="Sleeping over">
          <div className="card">
            {nightCounts(
              families.map((h) => e.functions.map((d) => { const x = facts.find((y) => y.householdId === h.id && y.functionId === d.id); return !x || x.status === "pending" ? null : x.heads; })),
              per.length,
            ).map((count, i) => (
              <Row key={e.functions[i].id} low lead={<BedDouble size={24} aria-hidden />} title={`${per.length > 7 ? e.functions[i].name : e.functions[i].name.split(" ")[0]} night`} end={<b className="num">{n(count)}</b>} />
            ))}
          </div>
          <p className="small soft">From replies so far.</p>
        </Section>
      )}

      <Section title={waiting.length ? `${many(waiting.length, "family", "families")} still to reply` : "Everyone has replied"}>
        {waiting.length > 0 && (
          <div className="card">
            {waiting.slice(0, SHOWN).map(({ family: f, state }) => (
              <Row key={f.id} lead={<Avatar name={f.name} on={false} />} title={f.name} sub={[f.count === null ? null : many(f.count, "person", "people"), state].filter(Boolean).join(" · ")} end={<ChevronRight size={20} aria-hidden />} onClick={() => open({ is: "family", id: f.id })} />
            ))}
            {waiting.length > SHOWN && (
              <Row low title={<span className="gets">See all {n(waiting.length)} in Guests</span>} onClick={() => pick("guests")} />
            )}
          </div>
        )}
      </Section>

      {e.costs && <MoneyRow e={e} go={() => pick("money")} />}

      <Section title={single ? `How ${n(single.f.expected)} is worked out` : "How expected is worked out"}>
        {per.map(({ fn, f }) => (
          <p key={fn.id} className="soft">
            {!single && <b>{fn.name}: </b>}
            {n(f.confirmedHeads)} who said yes × {pct(rates.yesShowRate)}, plus {f.pendingPeople % 1 ? "about " : ""}{n(Math.round(f.pendingPeople))} still to reply × {pct(rates.pendingShowRate)}
            {single ? "." : ` = ${n(f.expected)}.`}
          </p>
        ))}
      </Section>
    </>
  );
}

/** A new event: the steps to a headcount. */
function NewHome({ e, open }: { e: AppHostEvent; open: (d: Detail) => void }) {
  const first = e.functions[0];
  const step = (at: number, title: string, text: ReactNode, more?: ReactNode) => (
    <li className="row" style={{ alignItems: "flex-start", padding: 16 }}>
      <span className={`avatar step-no${at === 1 ? " done" : ""}`} aria-hidden>{at === 1 ? <Check size={20} /> : at}</span>
      <span className="grow">
        <span style={{ display: "block", fontWeight: 500 }}>{title}</span>
        <span className="small soft" style={{ display: "block" }}>{text}</span>
        {more && <span style={{ display: "block", paddingTop: 8 }}>{more}</span>}
      </span>
    </li>
  );
  return (
    <>
      <div>
        <h2 className="ask">Ready for your guests</h2>
        <p className="soft">Your headcount fills up here as families reply.</p>
      </div>
      <ol className="card" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {step(1, "Event created", [e.kind === "trip" ? tripRange(e.functions.map((f) => f.startsAt)) : shortWhen(first.startsAt), first.venue].filter(Boolean).join(", "))}
        {step(
          2,
          "Add your guests",
          "One entry for each family.",
          <button type="button" className="btn" onClick={() => open({ is: "add" })}>
            <Plus size={20} aria-hidden /> Add guests
          </button>,
        )}
        {step(3, "Send the invitation", "Each family gets a link of its own to reply on.")}
        {step(
          4,
          "Share the work",
          `Up to ${e.settings?.maxCoOwners ?? 3} co-owners can help with the list.`,
          e.settings && (
            <button type="button" className="btn line" onClick={() => open({ is: "hosts" })}>
              Co-owners
            </button>
          ),
        )}
      </ol>
    </>
  );
}

const Stat = ({ v, label }: { v: number; label: string }) => (
  <span>
    <b className="num">{n(v)}</b>
    <span className="small">{label}</span>
  </span>
);

function MoneyRow({ e, go }: { e: AppHostEvent; go: () => void }) {
  const costs = e.costs!;
  const list = costs.is === "wedding" ? costs.expenses : costs.book.expenses;
  if (!list.length) return null;
  const total = list.reduce((s, x) => s + x.amount, 0);
  const due = list.reduce((s, x) => s + dueOf(x), 0);
  let sub = due ? `${rs(due)} still to pay` : "All paid";
  if (costs.is === "shared" && costs.book.splitting && !costs.advances) {
    const host = costs.book.people.find((p) => p.host);
    const v = host ? balances(costs.book).get(host.id)!.balance : 0;
    sub = v > 0 ? `You get back ${rs(v)}` : v < 0 ? `You owe ${rs(-v)}` : sub;
  }
  return (
    <Section title="Money">
      <div className="card">
        <Row lead={<Wallet size={24} aria-hidden />} title={`${rs(total)} of costs so far`} sub={sub} end={<ChevronRight size={20} aria-hidden />} onClick={go} />
      </div>
    </Section>
  );
}
