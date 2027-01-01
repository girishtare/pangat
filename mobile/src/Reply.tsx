import { useState, type ReactNode } from "react";
import { seenOf } from "@lib/appForms";
import type { AppChange, AppEvent, AppFamily, AppGuestEvent, AppHostEvent, AppSeen } from "@lib/appApi";
import { formatDay, t } from "@lib/i18n";
import { SECOND_LANGUAGES } from "@lib/languages";
import { startTripAnswer, tripAnswers, tripHeads } from "@lib/trip";
import { MAX_HEADS, pick, type ArrivalSlot, type FunctionInfo, type Lang, type ResponseRecord } from "@lib/types";
import { shortWhen } from "@lib/when";
import { change } from "./api";
import { Chips, Head, n, Section, Stepper } from "./ui";

// A family's reply: their own, or entered by a host. The same questions as the
// website's reply page, sent with what the reply said when this was opened.

/** What every form in an event gets. `put`: show this event from now on. `done`: saved, so leave. */
export interface FormPage {
  back: () => void;
  put: (event: AppEvent | null | undefined) => void;
  done: (event: AppEvent | null, text: string, steps?: number, link?: string) => void;
}

interface Questions {
  slug: string;
  trip: boolean;
  askArrival: boolean;
  /** Where a first answer starts. */
  usual: number;
  functions: FunctionInfo[];
  replies: ResponseRecord[];
}

const SLOTS: ArrivalSlot[] = ["early", "on_time", "late"];
type Answers = Extract<AppChange, { do: "reply" }>["answers"];

/** "4 coming", "Lunch 2, Dinner 3", "can’t come". */
function inWords(functions: FunctionInfo[], replies: ResponseRecord[]): string {
  const yes = functions.flatMap((f) => replies.filter((r) => r.functionId === f.id && r.status === "yes").map((r) => ({ name: f.name.en, r })));
  if (!replies.length) return "No reply";
  if (!yes.length) return "Can’t come";
  const same = yes.length === functions.length && yes.every((x) => x.r.heads === yes[0].r.heads);
  const nonveg = Math.max(0, ...yes.map((x) => x.r.nonveg));
  return `${same ? `${n(yes[0].r.heads)} coming` : yes.map((x) => `${x.name} ${n(x.r.heads)}`).join(", ")}${nonveg ? `, ${n(nonveg)} non-veg` : ""}`;
}

function useReply(q: Questions) {
  const ids = q.functions.map((f) => f.id);
  const usual = Math.min(MAX_HEADS, q.usual);
  const [trip, setTrip] = useState(() => startTripAnswer(ids, q.replies, usual));
  const [each, setEach] = useState(() =>
    Object.fromEntries(
      q.functions.map((f) => {
        const r = q.replies.find((x) => x.functionId === f.id);
        const yes = r?.status === "yes";
        return [f.id, { coming: r ? yes : null, heads: yes ? r.heads : usual, nonveg: yes ? r.nonveg : 0, arrival: r?.arrivalSlot ?? "on_time" }] as [string, { coming: boolean | null; heads: number; nonveg: number; arrival: ArrivalSlot }];
      }),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Someone else's reply, saved while this was open. */
  const [theirs, setTheirs] = useState<{ replies: ResponseRecord[]; mine: Answers } | null>(null);
  const heads = tripHeads(trip, ids);
  return {
    ...q, ids, trip, each, heads, most: Math.max(...heads), busy, error, theirs, setError, setTheirs, setBusy,
    setTrip: (p: Partial<typeof trip>) => (setError(null), setTrip({ ...trip, ...p })),
    setOne: (id: string, p: Partial<(typeof each)[string]>) => {
      setError(null);
      const one = { ...each[id], ...p };
      setEach({ ...each, [id]: { ...one, nonveg: Math.min(one.nonveg, one.heads) } });
    },
    answers: (coming?: boolean): Answers =>
      q.trip
        ? tripAnswers({ ...trip, nonveg: Math.min(trip.nonveg, Math.max(...heads)) }, ids).map((a) => (coming === false ? { ...a, coming: false, heads: 0, veg: 0 } : a))
        : q.functions.map((f) => {
            const a = each[f.id];
            const yes = coming ?? a.coming === true;
            return { functionId: f.id, coming: yes, heads: yes ? a.heads : 0, veg: yes ? a.heads - a.nonveg : 0, arrivalSlot: yes && q.askArrival ? a.arrival : null };
          }),
  };
}
type Form = ReturnType<typeof useReply>;

/** Sends it; when the reply is no longer the one they started from, asks instead. */
async function send(x: Form, page: FormPage, answers: Answers, seen: AppSeen, make: (answers: Answers, seen: AppSeen) => AppChange, now: (e: AppEvent) => ResponseRecord[] | undefined, saved: string) {
  x.setBusy(true);
  x.setError(null);
  x.setTheirs(null);
  const r = await change(x.slug, make(answers, seen));
  x.setBusy(false);
  if (r.ok) return page.done(r.event, saved);
  if (r.changed && r.event) page.put(r.event);
  const replies = r.changed && r.event ? now(r.event) : undefined;
  const moved = replies && JSON.stringify(seenOf(replies)) !== JSON.stringify(seen);
  if (moved) x.setTheirs({ replies, mine: answers });
  else x.setError(r.error);
}

/** On a long form the question would otherwise open below the screen. */
const show = (el: HTMLElement | null) => el?.focus();

function Changed({ x, own, back, again }: { x: Form; own: boolean; back: () => void; again: (mine: Answers, seen: AppSeen) => void }) {
  if (!x.theirs) return null;
  return (
    <section className="card pad" role="alertdialog" aria-label="This reply has changed" tabIndex={-1} ref={show}>
      <p style={{ fontWeight: 500 }}>{own ? "Someone changed your reply" : "Their reply has changed"} while this was open</p>
      <p className="soft">It now says: {inWords(x.functions, x.theirs.replies)}. Yours isn’t saved yet.</p>
      <div className="acts" style={{ paddingTop: 12 }}>
        <button type="button" className="btn" onClick={back}>
          Keep that reply
        </button>
        <button type="button" className="btn line" disabled={x.busy} onClick={() => again(x.theirs!.mine, seenOf(x.theirs!.replies))}>
          Save mine instead
        </button>
      </div>
    </section>
  );
}

const Tick = ({ on, set, title, sub }: { on: boolean; set: (on: boolean) => void; title: ReactNode; sub?: ReactNode }) => (
  <label className="row tick">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    <span className="grow">
      <span style={{ display: "block" }}>{title}</span>
      {sub && <span className="small soft" style={{ display: "block" }}>{sub}</span>}
    </span>
  </label>
);

/** How many, how many non-veg and when, for one function. `host`: about them, not "you". */
function OneFunction({ x, f, lang, host }: { x: Form; f: FunctionInfo; lang: Lang; host?: boolean }) {
  const a = x.each[f.id];
  const steps = { less: t(lang, "oneLess"), more: t(lang, "oneMore") };
  return (
    <>
      <div className="card">
        <Stepper {...steps} label={host || x.functions.length > 1 ? t(lang, "howMany") : t(lang, "howManyYou")} value={a.heads} min={1} change={(heads) => x.setOne(f.id, { heads })} />
        {f.catered && !f.vegOnly && <Stepper {...steps} label={t(lang, "howManyNonVeg")} hint={`${t(lang, "vegetarian")}: ${a.heads - a.nonveg}`} value={a.nonveg} max={a.heads} change={(nonveg) => x.setOne(f.id, { nonveg })} />}
      </div>
      {f.catered && f.vegOnly && <p className="small soft">{t(lang, "vegOnlyNote")}</p>}
      {x.askArrival && (
        <Section title={host ? "When will they arrive?" : t(lang, "arrival")}>
          <Chips label="Arrival" items={SLOTS.map((s) => [s, t(lang, s)])} current={a.arrival} pick={(arrival) => x.setOne(f.id, { arrival })} />
        </Section>
      )}
    </>
  );
}

/** Which days, and how many on each. */
function Days({ x, lang, host }: { x: Form; lang: Lang; host?: boolean }) {
  const { trip, heads, ids, most } = x;
  const steps = { less: t(lang, "oneLess"), more: t(lang, "oneMore") };
  const mixed = x.functions[0].catered && !x.functions[0].vegOnly;
  const replied = new Set(x.replies.map((r) => r.functionId));
  const split = (on: boolean) =>
    x.setTrip(on ? { each: Object.fromEntries(ids.map((id, i) => [id, heads[i]])) } : { each: null, count: Math.max(1, most), on: Object.fromEntries(ids.map((id, i) => [id, heads[i] > 0])) });
  const under = (f: FunctionInfo) => [f.plan, !host && replied.size > 0 && !replied.has(f.id) && t(lang, "newDay")].filter(Boolean).join(" · ");
  return (
    <>
      <Section title={t(lang, "whichDays")}>
        <div className="card">
          {x.functions.map((f, i) => (
            <Tick
              key={f.id}
              title={pick(f.name, lang)}
              sub={under(f)}
              on={heads[i] > 0}
              set={(on) => x.setTrip(trip.each ? { each: { ...trip.each, [f.id]: on ? Math.max(1, most) : 0 } } : { on: { ...trip.on, [f.id]: on } })}
            />
          ))}
        </div>
      </Section>
      <Section title={host ? "How many?" : t(lang, trip.each ? "perDay" : "howManyYou")}>
        {host ? (
          <Chips label="How many" items={[["same", "Same every day"], ["each", "Different each day"]]} current={trip.each ? "each" : "same"} pick={(v) => split(v === "each")} />
        ) : (
          <p>
            <button type="button" className="btn text" onClick={() => split(!trip.each)}>
              {t(lang, trip.each ? "sameNumber" : "notSame")}
            </button>
          </p>
        )}
        <div className="card">
          {trip.each ? (
            x.functions.map((f, i) => <Stepper key={f.id} {...steps} label={pick(f.name, lang)} value={heads[i]} change={(v) => x.setTrip({ each: { ...trip.each, [f.id]: v } })} />)
          ) : (
            <Stepper {...steps} label={host ? "People" : t(lang, "howManyYou")} value={trip.count} min={1} change={(count) => x.setTrip({ count })} />
          )}
          {mixed && <Stepper {...steps} label={host ? "Non-vegetarian" : t(lang, "howManyNonVeg")} hint={`${t(lang, "vegetarian")}: ${most - Math.min(trip.nonveg, most)}`} value={Math.min(trip.nonveg, most)} max={most} change={(nonveg) => x.setTrip({ nonveg })} />}
        </div>
      </Section>
    </>
  );
}

const ComingChips = ({ lang, value, pick: set }: { lang: Lang; value: boolean | null; pick: (v: boolean) => void }) => (
  <Chips label={t(lang, "coming")} items={[["yes", t(lang, "coming")], ["no", t(lang, "notComing")]]} current={value === null ? ("" as "yes") : value ? "yes" : "no"} pick={(v) => set(v === "yes")} />
);

const EachFunction = ({ x, lang, host }: { x: Form; lang: Lang; host?: boolean }) =>
  x.functions.map((f) => (
    <section key={f.id} className="sect" style={{ gap: 12 }}>
      {x.functions.length > 1 && (
        <div>
          <h2 style={{ fontWeight: 500 }}>{pick(f.name, lang)}</h2>
          <p className="small soft">{shortWhen(f.startsAt)}</p>
        </div>
      )}
      <ComingChips lang={lang} value={x.each[f.id].coming} pick={(coming) => x.setOne(f.id, { coming })} />
      {x.each[f.id].coming && <OneFunction x={x} f={f} lang={lang} host={host} />}
    </section>
  ));

/* ---------- A host, for a family ---------- */

export function ReplyFor({ e, f, ...page }: FormPage & { e: AppHostEvent; f: AppFamily }) {
  const trip = e.kind === "trip";
  const functions = e.functions.filter((x) => f.functionIds.includes(x.id)).map((x): FunctionInfo => ({ ...x, name: { en: x.name, mr: null } }));
  // As they were when this was opened: an update meanwhile mustn't look like the host has seen it.
  const [start] = useState(() => ({ slug: e.slug, trip, askArrival: !trip && e.edit!.askArrival, usual: f.count ?? 2, functions, replies: f.replies ?? [] }));
  const x = useReply(start);
  const [coming, setComing] = useState<boolean | null>(start.replies.length ? start.replies.some((r) => r.status === "yes") : null);
  const go = (answers: Answers, seen: AppSeen) =>
    send(x, page, answers, seen, (answers, seen) => ({ do: "reply-for", id: f.id, answers, seen }), (ev) => (ev.as === "host" ? ev.families.find((h) => h.id === f.id)?.replies : undefined), "Saved. What you changed is marked as entered by a host.");
  const ready = trip ? coming === false || (coming === true && x.most > 0) : x.functions.every((fn) => x.each[fn.id].coming !== null);
  return (
    <div className="page">
      <Head title={`${f.name}’s reply`} back={page.back} />
      <main>
        <p className="soft">Use this when they tell you by phone or in person. They can still change it from their link.</p>
        {trip ? (
          <>
            <ComingChips lang="en" value={coming} pick={(v) => (x.setError(null), setComing(v))} />
            {coming && <Days x={x} lang="en" host />}
            {coming && x.most === 0 && <p className="owes">Choose at least one day, or Can’t come.</p>}
          </>
        ) : (
          <EachFunction x={x} lang="en" host />
        )}
        <p className="small soft">The reply is marked as entered by you.</p>
        <Changed x={x} own={false} back={page.back} again={go} />
      </main>
      <div className="foot">
        {x.error && <p className="error" role="alert">{x.error}</p>}
        <button type="button" className="btn" disabled={!ready || x.busy || !!x.theirs} onClick={() => go(x.answers(trip ? coming! : undefined), seenOf(start.replies))}>
          {x.busy ? "Saving" : "Save their reply"}
        </button>
      </div>
    </div>
  );
}

/* ---------- A friend, for their own family ---------- */

export function OwnReply({ e, ...page }: FormPage & { e: AppGuestEvent }) {
  const [view] = useState(e.form!);
  const second = view.event.secondLang;
  const [lang, setLang] = useState<Lang>(second && view.household.lang === "mr" ? second : "en");
  const trip = !!view.party?.trip;
  const x = useReply({ slug: e.slug, trip, askArrival: !trip && view.party?.askArrival !== false, usual: view.household.softCap ?? 2, functions: view.functions, replies: view.responses });
  const many = !trip && view.functions.length > 1;
  const go = (answers: Answers, seen: AppSeen) => send(x, page, answers, seen, (answers, seen) => ({ do: "reply", answers, seen }), (ev) => (ev.as === "guest" ? ev.form?.responses : undefined), "Your reply is saved.");
  const yes = () => {
    const missed = many && view.functions.find((f) => x.each[f.id].coming === null);
    if (missed) return x.setError(t(lang, "answerToo").replace("{name}", pick(missed.name, lang)));
    if (trip && x.most === 0) return x.setError(t(lang, "oneDay"));
    go(x.answers(many ? undefined : true), seenOf(view.responses));
  };
  return (
    <div className="page" lang={lang}>
      <Head title={t(lang, "yourReply")} back={page.back} />
      <main>
        {second && <Chips label="Language" items={[["en", "English"], [second, SECOND_LANGUAGES[second].own]]} current={lang as "en" | typeof second} pick={setLang} />}
        <div>
          <p className="small soft">{t(lang, "forName").replace("{name}", pick(view.household.name, lang))}</p>
          <h2 style={{ fontSize: "1.375rem", lineHeight: "1.75rem" }}>{pick(view.event.name, lang)}</h2>
        </div>
        {trip ? <Days x={x} lang={lang} /> : many ? <EachFunction x={x} lang={lang} /> : <OneFunction x={x} f={view.functions[0]} lang={lang} />}
        <Changed x={x} own back={page.back} again={go} />
        {x.error && <p className="error" role="alert">{x.error}</p>}
        <div className="sect" style={{ gap: 8 }}>
          <button type="button" className="btn wide" disabled={x.busy || !!x.theirs} onClick={yes}>
            {x.busy ? t(lang, "saving") : t(lang, "submit")}
          </button>
          {!many && (
            <button type="button" className="btn text wide" disabled={x.busy || !!x.theirs} onClick={() => go(x.answers(false), seenOf(view.responses))}>
              {t(lang, "sorryNo")}
            </button>
          )}
        </div>
        <p className="small soft" style={{ textAlign: "center" }}>{t(lang, "changeBy").replace("{date}", formatDay(view.event.cutoffAt, lang))}</p>
      </main>
    </div>
  );
}
