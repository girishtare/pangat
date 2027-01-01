"use client";

import { useState } from "react";
import { Cake, Heart, House, Luggage, Plus, Users, X, type LucideIcon } from "lucide-react";
import { isValidDate, shiftDate } from "@/lib/events";
import { asksFor, CHOOSE_FOR, INVITE_FOR } from "@/lib/inviteFor";
import type { InviteFor } from "@/lib/types";
import { languagesFor, SECOND_LANGUAGES, type SecondCode } from "@/lib/languages";
import { defaultName, KIND_NAME, KIND_SETUP, NEW_KINDS, startCutoff, suggestName, type Food, type NewKind, type SecondLang } from "@/lib/newEvent";
import { MAX_PLAN, tripDates, tripDayName, tripLength } from "@/lib/trip";
import ForChoice from "../../ui/ForChoice";
import { MarathiInput } from "../../ui/MarathiInput";
import { SecondLangProvider } from "../../ui/SecondLang";
import { useFormAction } from "../../ui/useFormAction";
import { createEventAction, type NewEventState } from "./actions";

const ICON: Record<NewKind, LucideIcon> = { wedding: Heart, birthday: Cake, housewarming: House, get_together: Users, trip: Luggage };
/** What tells a get-together and a trip apart. */
const KIND_NOTE: Partial<Record<NewKind, string>> = { get_together: "One day", trip: "Several days" };

export default function NewEventForm({ today }: { today: string }) {
  const [state, action, pending] = useFormAction(createEventAction);
  const [kind, setKind] = useState<NewKind>("wedding");
  // The date stays when the kind changes; everything else starts again.
  const [date, setDate] = useState("");
  // English always; None first and chosen to start with (owner, 31 Dec).
  const [chosen, setSecond] = useState<SecondLang>("none");
  // Nothing chosen to start with: the event can’t be created without it.
  const [inviteFor, setInviteFor] = useState<InviteFor | null>(null);
  // A language this kind of event can't have yet falls back to None.
  const languages = languagesFor(kind);
  const second = languages.find((l) => l === chosen) ?? null;

  return (
    <form onSubmit={action} className="space-y-4">
      <fieldset className="card p-[18px] sm:p-[22px]">
        <legend className="sr-only">Kind of event</legend>
        <h2 aria-hidden="true" className="font-display text-[1.25rem] text-ink">
          What are you hosting?
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
          {NEW_KINDS.map((k) => {
            const Icon = ICON[k];
            return (
              <label
                key={k}
                className="relative flex min-h-[5.25rem] cursor-pointer flex-col gap-0.5 rounded-xl border-2 border-line bg-card p-3 font-bold has-[:checked]:border-kumkum has-[:checked]:bg-kumkum-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-haldi-deep"
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                <Icon className="h-5 w-5 text-kumkum" aria-hidden="true" />
                {KIND_NAME[k]}
                {KIND_NOTE[k] && <span className="text-[0.8125rem] font-normal text-ink-soft">{KIND_NOTE[k]}</span>}
              </label>
            );
          })}
        </div>
        <p className="hint mt-2">Naming ceremony, puja, office event and others come later.</p>
      </fieldset>

      {asksFor(kind) && (
        <fieldset className={`card p-[18px] sm:p-[22px] ${state?.fields.includes("inviteFor") && !inviteFor ? "border-danger" : ""}`}>
          <legend className="sr-only">Who is each invitation for?</legend>
          <h2 aria-hidden="true" className="font-display text-[1.25rem] text-ink">
            Who is each invitation for?
          </h2>
          <ForChoice value={inviteFor} onChange={setInviteFor} />
          {state?.fields.includes("inviteFor") && !inviteFor && <p className="mt-2 text-[0.9375rem] font-semibold text-danger">{CHOOSE_FOR}</p>}
          <p className="hint mt-2">You can change this later in Event settings.</p>
        </fieldset>
      )}

      <section className="card p-[18px] sm:p-[22px]">
        <label className="block max-w-md">
          <span className="label">Second language</span>
          <select name="secondLang" value={second ?? "none"} onChange={(e) => setSecond(e.target.value as SecondLang)} className="input">
            <option value="none">None (English only)</option>
            {languages.map((l) => (
              <option key={l} value={l}>
                {SECOND_LANGUAGES[l].name}
              </option>
            ))}
          </select>
          <span className="hint mt-1 block">
            What guests can read besides English.{kind === "wedding" ? " Hindi isn't ready for weddings yet." : ""}
          </span>
        </label>
      </section>

      {/* After a failed try the errors belong to the kind that was sent, so they go with a change of kind. */}
      <SecondLangProvider code={second}>
        <Details key={kind} kind={kind} one={asksFor(kind) && inviteFor === "person"} second={second} date={date} setDate={setDate} today={today} state={state} />
      </SecondLangProvider>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="hint">The kind of event can&apos;t be changed later.{kind === "trip" ? " The dates can." : ""}</p>
        <button type="submit" disabled={pending} className="btn btn-primary min-h-[3.25rem] w-full text-base sm:w-auto sm:px-8">
          {pending ? "Creating…" : "Create event"}
        </button>
      </div>
    </form>
  );
}

interface Row {
  id: number;
  en: string;
  mr: string;
  offset: number;
  /** Null until the host picks a day of its own. */
  date: string | null;
  time: string;
  food: Food;
  on: boolean;
  added: boolean;
}

function Details({ kind, one, second, date, setDate, today, state }: { kind: NewKind; one: boolean; second: SecondCode | null; date: string; setDate: (d: string) => void; today: string; state: NewEventState }) {
  const setup = KIND_SETUP[kind];
  const marathiOn = second !== null;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [ownName, setOwnName] = useState<string | null>(null);
  const [ownCutoff, setOwnCutoff] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>(() => setup.functions.map((f, id) => ({ ...f, id, date: null, added: false })));
  const [groups, setGroups] = useState<string[]>(() => setup.groups.map(([en]) => en));
  const [newGroup, setNewGroup] = useState("");
  const [groupError, setGroupError] = useState<string | null>(null);

  const trip = kind === "trip";
  const [last, setLast] = useState("");
  // Plans stay with their day while the dates change.
  const [plans, setPlans] = useState<Record<string, string>>({});
  const length = trip ? tripLength(date, last) : null;

  const dated = isValidDate(date);
  const usual = dated ? startCutoff(date, setup.cutoffDays, today) : null;
  const nameEn = ownName ?? suggestName(kind, answers);
  const outline = (field: string) => (state?.fields.includes(field) ? "input border-danger" : "input");
  const change = (id: number, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const fed = rows.filter((r) => r.on && r.food === "both").map((r) => r.en || "a new function");

  const addGroup = () => {
    const name = newGroup.replace(/\s+/g, " ").trim();
    if (!name) return;
    const same = groups.find((g) => g.toLowerCase() === name.toLowerCase());
    if (same) return setGroupError(`${same} is already there.`);
    if (groups.length >= 6) return setGroupError("You can have up to 6 groups.");
    setGroups([...groups, name]);
    setNewGroup("");
    setGroupError(null);
  };

  const questions = setup.questions.map((q) => (
    <label key={q.key} className="block">
      <span className="label">{q.label}</span>
      <input
        name={`q_${q.key}`}
        maxLength={q.key === "map" ? 500 : q.key === "where" ? 200 : 60}
        value={answers[q.key] ?? ""}
        onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })}
        placeholder={q.placeholder}
        className={outline(q.key)}
      />
    </label>
  ));

  return (
    <>
      <section className="card space-y-4 p-[18px] sm:p-[22px]" aria-labelledby="about">
        <h2 id="about" className="font-display text-[1.25rem] text-ink">
          {setup.heading}
        </h2>
        {!trip && (
          <div className={`grid gap-4 ${setup.questions.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>{questions}</div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="label">Name guests see</span>
            <input name="nameEn" maxLength={120} value={nameEn} onChange={(e) => setOwnName(e.target.value)} className={outline("nameEn")} />
          </label>
          {marathiOn ? <MarathiInput label="Name in Marathi" kind="event" from="nameEn" /> : !trip && <div className="hidden md:block" />}
          {trip && questions}
          {trip && marathiOn && <div className="hidden md:block" />}
          <div className={trip ? "grid grid-cols-2 gap-3 max-[24rem]:grid-cols-1" : ""}>
            <label className="block min-w-0">
              <span className="label">{setup.dateLabel}</span>
              <input
                name="date"
                type="date"
                min={today}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (last && last < e.target.value) setLast(e.target.value);
                }}
                className={outline("date")}
              />
            </label>
            {trip && (
              <label className="block min-w-0">
                <span className="label">Last day</span>
                <input name="last" type="date" min={date || today} value={last} onChange={(e) => setLast(e.target.value)} className={outline("last")} />
              </label>
            )}
          </div>
          <label className="block">
            <span className="label">Replies close</span>
            <input name="cutoff" type="date" value={ownCutoff ?? usual?.date ?? ""} onChange={(e) => setOwnCutoff(e.target.value)} className={outline("cutoff")} />
            <span className="hint mt-1 block">
              {usual?.late && ownCutoff === null
                ? `The usual ${setup.cutoffDays} days before has passed, so replies close ${usual.date === date ? "on the day" : "the day before"}, at 11:59 pm.`
                : `Usually ${setup.cutoffDays} days before${trip ? ", so you can book" : ", at 11:59 pm"}.`}
            </span>
          </label>
        </div>
        {length && (
          <p role="status" className={`font-semibold ${length.ok ? "text-kumkum" : "text-haldi-deep"}`}>
            {length.text}
          </p>
        )}
      </section>

      {trip && <TripDays dates={length?.ok ? tripDates(date, last) : []} plans={plans} setPlan={(d, v) => setPlans({ ...plans, [d]: v })} />}

      {!trip && (
        <>
          <section className="card space-y-3 p-[18px] sm:p-[22px]" aria-labelledby="happens">
            <h2 id="happens" className="font-display text-[1.25rem] text-ink">
              What happens on the day
            </h2>
            {rows.map((r) => (
              <div key={r.id} className={`rounded-xl border p-3 ${r.on ? "border-line bg-sand-soft" : "border-dashed border-line"}`}>
                <label className="flex min-h-11 items-center gap-3 font-bold">
                  <input type="checkbox" name="row" value={r.id} checked={r.on} onChange={(e) => change(r.id, { on: e.target.checked })} className="h-6 w-6 shrink-0 accent-kumkum" />
                  <span>
                    {r.added ? r.en || "New function" : r.en}
                    {!r.added && marathiOn && (
                      <span lang={second ?? "mr"} className="font-normal text-ink-soft">
                        {" · "}
                        {defaultName(r.en, second, r.mr)}
                      </span>
                    )}
                  </span>
                </label>
                {r.on && (
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    {r.added ? (
                      <>
                        <label className={marathiOn ? "block" : "block sm:col-span-3"}>
                          <span className="label">{marathiOn ? "Name in English" : "Name"}</span>
                          <input name={`fnEn_${r.id}`} maxLength={60} value={r.en} onChange={(e) => change(r.id, { en: e.target.value })} className="input" />
                        </label>
                        {marathiOn && <MarathiInput label="Name in Marathi" kind="function" from={`fnEn_${r.id}`} name={`fnMr_${r.id}`} className="block sm:col-span-2" />}
                      </>
                    ) : (
                      <>
                        <input type="hidden" name={`fnEn_${r.id}`} value={r.en} />
                        <input type="hidden" name={`fnMr_${r.id}`} value={defaultName(r.en, second, r.mr)} />
                      </>
                    )}
                    <label className="block">
                      <span className="label">Day</span>
                      <input name={`fnDate_${r.id}`} type="date" value={r.date ?? (dated ? shiftDate(date, r.offset) : "")} onChange={(e) => change(r.id, { date: e.target.value })} className="input" />
                    </label>
                    <label className="block">
                      <span className="label">Starts</span>
                      <input name={`fnTime_${r.id}`} type="time" value={r.time} onChange={(e) => change(r.id, { time: e.target.value })} className="input" />
                    </label>
                    <label className="block">
                      <span className="label">Food</span>
                      <select name={`fnFood_${r.id}`} value={r.food} onChange={(e) => change(r.id, { food: e.target.value as Food })} className="input">
                        <option value="both">Veg and non-veg</option>
                        <option value="veg">Veg only</option>
                        <option value="none">No food</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
            ))}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={rows.length >= 15}
              onClick={() => setRows([...rows, { id: rows.length, en: "", mr: "", offset: 0, date: null, time: "18:00", food: "both", on: true, added: true }])}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              Another function
            </button>
          </section>

          <section className="card space-y-4 p-[18px] sm:p-[22px]" aria-labelledby="setup">
            <h2 id="setup" className="font-display text-[1.25rem] text-ink">
              How Pangat sets it up
            </h2>
            {kind === "wedding" ? (
              <p>Guests are listed under the bride&apos;s side and the groom&apos;s side.</p>
            ) : (
              <fieldset>
                <legend className="label">Group your guests</legend>
                <p className="hint mb-2">Only you see these. They filter your list and headcount.</p>
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => (
                    <span key={g} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-sand pl-4 pr-1 font-bold">
                      <input type="hidden" name="group" value={g} />
                      {g}
                      <button type="button" onClick={() => setGroups(groups.filter((x) => x !== g))} aria-label={`Remove ${g}`} className="grid h-9 w-9 place-items-center rounded-full hover:bg-card">
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex max-w-md gap-2">
                  <input
                    aria-label="New group"
                    placeholder="New group"
                    maxLength={40}
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault(); // adds the group, doesn't create the event
                        addGroup();
                      }
                    }}
                    className="input min-w-0 flex-1"
                  />
                  <button type="button" onClick={addGroup} className="btn btn-secondary">
                    Add
                  </button>
                </div>
                {groupError && <p className="mt-1 text-[0.9375rem] text-danger">{groupError}</p>}
              </fieldset>
            )}
            <fieldset>
              <legend className="label">Also ask guests</legend>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="askArrival" defaultChecked={setup.askArrival} className="h-6 w-6 accent-kumkum" />
                <span>When they will arrive</span>
              </label>
            </fieldset>
            <ul className="hint space-y-1">
              <li>Each entry is one {kind === "wedding" ? "household" : one ? "person" : "family"}.</li>
              {fed.length > 0 && <li>Veg or non-veg is asked for {fed.join(", ")}.</li>}
              <li>{kind === "wedding" ? "Up to 3 co-owners on each side." : "Up to 3 co-owners, seeing everyone."}</li>
            </ul>
          </section>
        </>
      )}

      {state && state.errors.length > 0 && (
        <p role="alert" className="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3 font-bold text-danger-ink">
          {state.errors.join(" ")}
        </p>
      )}
    </>
  );
}

/** A line for each day of a trip, and the food for all of it. */
function TripDays({ dates, plans, setPlan }: { dates: string[]; plans: Record<string, string>; setPlan: (date: string, plan: string) => void }) {
  return (
    <section className="card space-y-4 p-[18px] sm:p-[22px]" aria-labelledby="each-day">
      <div>
        <h2 id="each-day" className="font-display text-[1.25rem] text-ink">
          What happens each day
        </h2>
        <p className="hint mt-1">{dates.length ? "A line for each day, if you like. Guests see it when they choose their days." : "Choose the first and last day, and each day shows here."}</p>
      </div>
      {dates.map((d) => (
        <label key={d} className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
          <span className="w-24 font-bold">{tripDayName(d)}</span>
          <input
            name={`plan_${d}`}
            aria-label={`Plan for ${tripDayName(d)}`}
            maxLength={MAX_PLAN}
            value={plans[d] ?? ""}
            onChange={(e) => setPlan(d, e.target.value)}
            placeholder="Plan (optional)"
            className="input min-w-0 flex-1 basis-56"
          />
        </label>
      ))}
      <label className="block max-w-[18.75rem]">
        <span className="label">Food</span>
        <select name="food" defaultValue="both" className="input">
          <option value="both">Veg and non-veg</option>
          <option value="veg">Veg only</option>
          <option value="none">No food</option>
        </select>
      </label>
    </section>
  );
}
