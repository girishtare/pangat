import { Cake, ChevronRight, Heart, House, Luggage, Plus, Users, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isValidDate, shiftDate } from "@lib/events";
import { languagesFor, SECOND_LANGUAGES } from "@lib/languages";
import { defaultName, KIND_NAME, KIND_SETUP, startCutoff, suggestName, type Food, type NewKind, type SecondLang } from "@lib/newEvent";
import { todayIst } from "@lib/todo";
import { tripDates, tripLength } from "@lib/trip";
import { makeEvent, web } from "./api";
import { usePhoneBack } from "./phoneBack";
import { Foods, Plans, Switch } from "./Settings";
import { Box, Head, Leave, Row, Section } from "./ui";

// Create an event: the website's form, one kind at a time. What each kind starts
// with and the checks are shared (src/lib/newEvent.ts).

const KINDS: [NewKind, string, LucideIcon][] = [
  ["get_together", "One day: lunch, dinner, a reunion", Users],
  ["trip", "2 to 14 days, people pick their days", Luggage],
  ["birthday", "One party", Cake],
  ["housewarming", "Puja, lunch or both", House],
  ["wedding", "Several functions, two sides. Made on the website", Heart],
];

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const newMark = () => [...crypto.getRandomValues(new Uint8Array(4))].map((v) => ALPHABET[v % ALPHABET.length]).join("");

export default function NewEvent({ back, made }: { back: () => void; made: (slug: string, name: string) => void }) {
  const [kind, setKind] = useState<NewKind | null>(null);
  const [leaving, setLeaving] = useState(false);
  const typed = useRef(false);
  // Newer browser engines return a promise here, which React would take for a clean-up function.
  useEffect(() => void window.scrollTo(0, 0), [kind]);
  const toKinds = () => ((typed.current = false), setLeaving(false), setKind(null));
  const leave = () => (typed.current ? setLeaving(true) : toKinds());
  usePhoneBack(leave, kind !== null);
  usePhoneBack(() => setLeaving(false), leaving);
  if (kind)
    return (
      <div style={{ display: "contents" }} onChange={() => (typed.current = true)}>
        <Form kind={kind} back={leave} made={made} />
        {leaving && <Leave stay={() => setLeaving(false)} go={toKinds} />}
      </div>
    );
  return (
    <div className="page">
      <Head title="Create an event" back={back} />
      <main>
        <p className="soft">What kind is it?</p>
        <div className="card">
          {KINDS.map(([k, note, Icon]) => (
            <Row key={k} lead={<Icon size={24} aria-hidden />} title={KIND_NAME[k]} sub={note} end={<ChevronRight size={20} aria-hidden />} {...(k === "wedding" ? { href: web("/host/new") } : { onClick: () => setKind(k) })} />
          ))}
        </div>
        <p className="small soft">The kind can’t be changed later.</p>
      </main>
    </div>
  );
}

interface Part {
  id: number;
  en: string;
  /** Null: the starting name's own translation. */
  mr: string | null;
  start: { en: string; mr: string } | null;
  /** Null until they pick a day of its own. */
  date: string | null;
  time: string;
  food: Food;
  on: boolean;
}

function Form({ kind, back, made }: { kind: NewKind; back: () => void; made: (slug: string, name: string) => void }) {
  const setup = KIND_SETUP[kind];
  const trip = kind === "trip";
  const today = todayIst();
  const [mark] = useState(newMark);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [ownName, setOwnName] = useState<string | null>(null);
  const [nameMr, setNameMr] = useState("");
  const [second, setSecond] = useState<SecondLang>("none");
  const [date, setDate] = useState("");
  const [last, setLast] = useState("");
  const [ownCutoff, setOwnCutoff] = useState<string | null>(null);
  const [parts, setParts] = useState<Part[]>(() => setup.functions.map((f, id) => ({ id, en: f.en, mr: null, start: { en: f.en, mr: f.mr }, date: null, time: f.time, food: f.food, on: f.on })));
  const [plans, setPlans] = useState<Record<string, string>>({});
  const [food, setFood] = useState<Food>("both");
  const [groups, setGroups] = useState(() => setup.groups.map(([en]) => ({ en, on: true })));
  const [newGroup, setNewGroup] = useState("");
  const [askArrival, setAskArrival] = useState(setup.askArrival);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [answers, ownName, date, last, ownCutoff, parts, plans, groups]);

  const usual = isValidDate(date) ? startCutoff(date, setup.cutoffDays, today) : null;
  const cutoff = ownCutoff ?? usual?.date ?? "";
  // A get-together is called what it is for; the other kinds suggest a name from the answers.
  const asked = setup.questions.filter((q) => !(kind === "get_together" && q.key === "what"));
  const nameEn = ownName ?? suggestName(kind, answers);
  const length = trip ? tripLength(date, last) : null;
  const on = parts.filter((p) => p.on);
  const change = (id: number, p: Partial<Part>) => setParts((all) => all.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const mrOf = (p: Part) => p.mr ?? (p.start && p.start.en === p.en ? defaultName(p.en, second, p.start.mr) : "");
  const before = asked.filter((q) => q.required);
  const after = asked.filter((q) => !q.required);

  const addGroup = () => {
    const en = newGroup.replace(/\s+/g, " ").trim();
    if (!en) return;
    setGroups((all) => (all.some((g) => g.en.toLowerCase() === en.toLowerCase()) ? all.map((g) => (g.en.toLowerCase() === en.toLowerCase() ? { ...g, on: true } : g)) : [...all, { en, on: true }]));
    setNewGroup("");
  };

  const save = async (x: FormEvent) => {
    x.preventDefault();
    setBusy(true);
    setError(null);
    const r = await makeEvent({
      kind, mark, nameEn, nameMr, date, last, cutoff, food, plans, askArrival, secondLang: second,
      answers: kind === "get_together" ? { ...answers, what: nameEn } : answers,
      functions: on.map((p) => ({ en: p.en, mr: mrOf(p), date: p.date ?? date, time: p.time, food: p.food })),
      groups: groups.filter((g) => g.on).map((g) => g.en),
    });
    setBusy(false);
    if (r.ok) made(r.slug, nameEn.trim());
    else setError(r.error);
  };

  const question = (q: (typeof asked)[number]) => (
    <Box key={q.key} label={q.required || trip ? q.label : `${q.label} (optional)`}>
      <input className="field" name={q.key} maxLength={q.key === "map" ? 500 : q.key === "where" ? 200 : 60} autoComplete="off" placeholder={q.placeholder} value={answers[q.key] ?? ""} onChange={(x) => setAnswers({ ...answers, [q.key]: x.target.value })} />
    </Box>
  );

  return (
    <form className="page" noValidate onSubmit={save}>
      <Head title={KIND_NAME[kind]} back={back} />
      <main>
        {before.map(question)}
        <Box label={kind === "get_together" ? "What for" : "Name guests see"}>
          <input className="field" name="nameEn" maxLength={120} autoComplete="off" placeholder={kind === "get_together" ? "Class of 2001 reunion" : trip ? "Alibaug weekend" : undefined} value={nameEn} onChange={(x) => setOwnName(x.target.value)} />
        </Box>
        <div className="two">
          <Box label={trip ? "First day" : "Date"}>
            <input className="field" name="date" type="date" min={today} value={date} onChange={(x) => (setDate(x.target.value), last && last < x.target.value && setLast(x.target.value))} />
          </Box>
          {trip ? (
            <Box label="Last day">
              <input className="field" name="last" type="date" min={date || today} value={last} onChange={(x) => setLast(x.target.value)} />
            </Box>
          ) : (
            on.length === 1 && (
              <Box label="Starts">
                <input className="field" name="time" type="time" value={on[0].time} onChange={(x) => change(on[0].id, { time: x.target.value })} />
              </Box>
            )
          )}
        </div>
        {length && <p role="status" className={`small ${length.ok ? "gets" : "owes"}`}>{length.text}</p>}
        {after.map(question)}

        {trip ? (
          <>
            <Plans days={length?.ok ? tripDates(date, last) : []} plans={plans} set={setPlans} />
            <Foods food={food} set={setFood} />
          </>
        ) : (
          <Section title="What happens on the day">
            {parts.map((p) => (
              <div key={p.id} className="card">
                <label className="row low tick">
                  <input type="checkbox" checked={p.on} onChange={(x) => change(p.id, { on: x.target.checked })} />
                  <span className="grow">{p.en || "Something else"}</span>
                </label>
                {p.on && (
                  <div className="pad stack" style={{ paddingTop: 0 }}>
                    <Box label="Name">
                      <input className="field" name={`fn-${p.id}`} maxLength={60} autoComplete="off" placeholder="Lunch" value={p.en} onChange={(x) => change(p.id, { en: x.target.value })} />
                    </Box>
                    {second !== "none" && (
                      <Box label={`In ${SECOND_LANGUAGES[second].name}`}>
                        <input className="field" name={`fnMr-${p.id}`} lang={second} maxLength={60} autoComplete="off" value={mrOf(p)} onChange={(x) => change(p.id, { mr: x.target.value })} />
                      </Box>
                    )}
                    {on.length > 1 && (
                      <div className="two">
                        <Box label="Day">
                          <input className="field" name={`day-${p.id}`} type="date" min={today} value={p.date ?? (isValidDate(date) ? shiftDate(date, 0) : "")} onChange={(x) => change(p.id, { date: x.target.value })} />
                        </Box>
                        <Box label="Starts">
                          <input className="field" name={`time-${p.id}`} type="time" value={p.time} onChange={(x) => change(p.id, { time: x.target.value })} />
                        </Box>
                      </div>
                    )}
                    <Box label="Food">
                      <select className="field" name={`food-${p.id}`} value={p.food} onChange={(x) => change(p.id, { food: x.target.value as Food })}>
                        <option value="both">Veg and non-veg</option>
                        <option value="veg">Veg only</option>
                        <option value="none">No food</option>
                      </select>
                    </Box>
                  </div>
                )}
              </div>
            ))}
            {parts.length < 15 && (
              <button type="button" className="btn text start" onClick={() => setParts([...parts, { id: parts.length, en: "", mr: null, start: null, date: null, time: "18:00", food: "both", on: true }])}>
                <Plus size={20} aria-hidden /> Something else that day
              </button>
            )}
          </Section>
        )}

        <Box label="Second language for guests">
          <select className="field" name="second" value={second} onChange={(x) => setSecond(x.target.value as SecondLang)}>
            <option value="none">None, English only</option>
            {languagesFor(kind).map((l) => (
              <option key={l} value={l}>{SECOND_LANGUAGES[l].name}</option>
            ))}
          </select>
        </Box>
        {second !== "none" && (
          <Box label={`Name in ${SECOND_LANGUAGES[second].name} (optional)`}>
            <input className="field" name="nameMr" lang={second} maxLength={120} autoComplete="off" value={nameMr} onChange={(x) => setNameMr(x.target.value)} />
          </Box>
        )}

        <Box label="Replies close" hint={usual?.late && ownCutoff === null ? `The usual ${setup.cutoffDays} days before has passed. You can change this later.` : "You can change this later."}>
          <input className="field" name="cutoff" type="date" value={cutoff} onChange={(x) => setOwnCutoff(x.target.value)} />
        </Box>

        {setup.groups.length > 0 && (
          <Section title="Group your guests">
            <p className="small soft">Only you see these. They filter your list and headcount.</p>
            <div className="card">
              {groups.map((g) => (
                <label key={g.en} className="row low tick">
                  <input type="checkbox" checked={g.on} onChange={(x) => setGroups(groups.map((y) => (y.en === g.en ? { ...y, on: x.target.checked } : y)))} />
                  <span className="grow">{g.en}</span>
                </label>
              ))}
            </div>
            <div className="apart" style={{ flexWrap: "nowrap" }}>
              <input className="field" aria-label="New group" placeholder="New group" maxLength={40} value={newGroup} onChange={(x) => setNewGroup(x.target.value)} onKeyDown={(x) => x.key === "Enter" && (x.preventDefault(), addGroup())} />
              <button type="button" className="btn line" style={{ flex: "none" }} onClick={addGroup}>Add</button>
            </div>
          </Section>
        )}
        {!trip && (
          <div className="card">
            <Switch name="Ask when they will arrive" note="Early, on time or a little late" on={askArrival} flip={setAskArrival} />
          </div>
        )}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Creating" : "Create event"}</button>
      </div>
    </form>
  );
}
