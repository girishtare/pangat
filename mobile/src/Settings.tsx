import { CalendarDays, ChevronRight, Clock, Globe, Link2, PartyPopper, Plus, Trash2, UserCheck, Users, Wallet, X } from "lucide-react";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import type { AppChange, AppEdit, AppEvent, AppEventForm, AppFunctionForm, AppHostEvent, AppSettings, AppTripForm } from "@lib/appApi";
import { seenOf } from "@lib/appForms";
import type { FriendAccess } from "@lib/friends";
import { SECOND_LANGUAGES } from "@lib/languages";
import type { Food } from "@lib/newEvent";
import { displayPhone } from "@lib/outreach";
import { dateChangeNotes, dateOf, MAX_PLAN, tripDates, tripLength, tripRange } from "@lib/trip";
import { dayOfDate, shortWhen } from "@lib/when";
import { change, useSaving } from "./api";
import { phone, START } from "./EditFamily";
import type { Act, Detail } from "./EventPages";
import { replyOf } from "./families";
import type { FormPage } from "./Reply";
import { Box, Clash, Head, many, n, Row, Section, Sure } from "./ui";

// Event settings, for the event's owner. The website does the checking
// (src/lib/eventChanges.ts). Weddings are set up on the website for now.

/** The event's owner, looking at an event the app can set up. */
export type Owned = AppHostEvent & { settings: AppSettings };
const More = () => <ChevronRight size={20} aria-hidden />;
const names = (all: string[]) => (all.length < 2 ? (all[0] ?? "") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);

/* ---------- The list ---------- */

const ACCESS: { key: keyof FriendAccess; name: string; note: string; icon: typeof Users }[] = [
  { key: "list", name: "Who’s coming", note: "Names and numbers, never mobiles", icon: Users },
  { key: "costs", name: "Costs", note: "What was spent and who owes", icon: Wallet },
  { key: "add", name: "They can add what they paid", note: "They change only their own", icon: Plus },
];

export function Settings({ e, open, act }: { e: Owned; open: (d: Detail) => void; act: Act }) {
  const s = e.settings;
  const trip = e.kind === "trip";
  const one = !trip && e.functions.length === 1 ? e.functions[0] : null;
  const co = s.hosts.filter((h) => !h.owner);
  const room = s.maxCoOwners - co.length;
  const second = e.edit?.secondLang && SECOND_LANGUAGES[e.edit.secondLang];
  return (
    <>
      <div className="card">
        {trip ? (
          <Row lead={<CalendarDays size={24} aria-hidden />} title="Dates and what happens" sub={[tripRange(e.functions.map((f) => f.startsAt)), e.functions[0]?.venue].filter(Boolean).join(", ")} end={<More />} onClick={() => open({ is: "when" })} />
        ) : one ? (
          <Row lead={<CalendarDays size={24} aria-hidden />} title="Date, time and place" sub={[shortWhen(one.startsAt), one.venue].filter(Boolean).join(", ")} end={<More />} onClick={() => open({ is: "when" })} />
        ) : (
          <Row lead={<PartyPopper size={24} aria-hidden />} title="Name" sub={e.name} end={<More />} onClick={() => open({ is: "when" })} />
        )}
        <Row lead={<Clock size={24} aria-hidden />} title="Replies and questions" sub={`Close ${dayOfDate(s.event.closes)}`} end={<More />} onClick={() => open({ is: "questions" })} />
        <Row lead={<Users size={24} aria-hidden />} title="Co-owners" sub={co.length ? `${names(co.map((h) => h.name || h.email))}${room > 0 ? `, and room for ${room} more` : ""}` : `Up to ${s.maxCoOwners} can help with the list`} end={<More />} onClick={() => open({ is: "hosts" })} />
        <Row lead={<Globe size={24} aria-hidden />} title="Second language" sub={second ? `${second.name}, chosen when you made the event` : "None, English only. Chosen when you made the event"} />
      </div>

      {!trip && (
        <Section title={one ? "Anything else on the day?" : "Functions"}>
          <div className="card">
            {!one && e.functions.map((f) => <Row key={f.id} title={f.name} sub={[shortWhen(f.startsAt), f.venue].filter(Boolean).join(", ")} end={<More />} onClick={() => open({ is: "fn", id: f.id })} />)}
            <Row low lead={<Plus size={24} aria-hidden />} title="Add a function" sub={one ? "Each one gets its own headcount" : undefined} onClick={() => open({ is: "fn" })} />
          </div>
        </Section>
      )}

      {s.friends && <FriendsSee e={e} access={s.friends.access} members={s.friends.members} open={open} act={act} />}

      <Section title="Careful with these">
        <div className="card">
          <Row lead={<X size={24} aria-hidden />} title="Clear a reply" sub="The family goes back to waiting" end={<More />} onClick={() => open({ is: "clear" })} />
          <Row low lead={<Trash2 size={24} aria-hidden color="var(--err)" />} title={<span className="error">Delete this event</span>} onClick={() => open({ is: "delete-event" })} />
        </div>
      </Section>
    </>
  );
}

export function Switch({ icon, name, note, on, off, flip }: { icon?: ReactNode; name: string; note?: string; on: boolean; off?: boolean; flip: (on: boolean) => void }) {
  const id = useId();
  return (
    <label className="row tick">
      {icon}
      <span className="grow">
        <span style={{ display: "block" }}>{name}</span>
        {note && <span id={id} className="small soft" style={{ display: "block" }}>{note}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch" aria-label={name} aria-describedby={note ? id : undefined} checked={on} disabled={off} onChange={(x) => flip(x.target.checked)} />
    </label>
  );
}

function FriendsSee({ e, access, members, open, act }: { e: Owned; access: FriendAccess; members: NonNullable<AppSettings["friends"]>["members"]; open: (d: Detail) => void; act: Act }) {
  // Moves at once; back to what is saved when the answer is in.
  const [moving, setMoving] = useState<Partial<FriendAccess>>({});
  const on = { ...access, ...moving };
  const flip = (key: keyof FriendAccess) => (v: boolean) => {
    setMoving({ [key]: v });
    act.run({ do: "access", key, on: v }).then(() => setMoving({}));
  };
  const inside = new Set(members.filter((m) => !m.asking).map((m) => m.familyId)).size;
  const asking = members.filter((m) => m.asking).length;
  return (
    <Section title="What friends see">
      <div className="card">
        <Switch icon={<Link2 size={24} aria-hidden />} name="Friends can sign in" note={`${n(inside)} of ${many(e.families.length, "family has", "families have")}`} on={on.signIn} off={act.busy} flip={flip("signIn")} />
        {on.signIn &&
          ACCESS.map(({ key, name, note, icon: Icon }) => (
            <Switch key={key} icon={<Icon size={24} aria-hidden />} name={name} note={note} on={on[key] && (key !== "add" || on.costs)} off={act.busy || (key === "add" && !on.costs)} flip={flip(key)} />
          ))}
        {on.signIn && <Row lead={<UserCheck size={24} aria-hidden />} title="Who has signed in" sub={asking ? <span className="owes">{many(asking, "person is", "people are")} waiting for your yes</span> : "See them, or remove someone"} end={<More />} onClick={() => open({ is: "members" })} />}
      </div>
      {!on.signIn && <p className="small soft">Nobody but the hosts can see the guest list or the costs. Replying never needs a sign-in.</p>}
    </Section>
  );
}

/* ---------- Forms: what both changed is asked about, the rest is kept ---------- */

/** What was typed here on top of what is there now, box by box: a box left alone takes theirs. */
function onTop<T>(mine: T, was: T, theirs: T): T {
  if (JSON.stringify(mine) === JSON.stringify(was)) return theirs;
  if (typeof mine !== "object" || !mine || !was || !theirs) return mine;
  return Object.fromEntries(Object.keys({ ...theirs, ...mine }).map((k) => [k, onTop(mine[k as keyof T], was[k as keyof T], theirs[k as keyof T])])) as T;
}

/** A form that started from `start`; `now` is the same part of the event after someone else's change. */
function useEdit<T extends object>(e: Owned, page: FormPage, start: T, now: (e: Owned) => T | null, send: (edit: AppEdit<T>) => AppChange) {
  const { busy, error, setError, send: go } = useSaving(e.slug, page.put);
  const [was, setWas] = useState(start);
  const [f, setForm] = useState(start);
  const [theirs, setTheirs] = useState<T | null>(null);
  const set = (p: Partial<T>) => (setError(null), setForm((x) => ({ ...x, ...p })));
  const save = async (from: T, to: T) => {
    setTheirs(null);
    const r = await go(send({ was: from, now: to }));
    if (r.ok) return page.done(r.event, r.message ?? "Saved.");
    if (r.changed && r.event?.as === "host" && r.event.settings) setTheirs(now(r.event as Owned));
  };
  const mine = () => save(theirs!, onTop(f, was, theirs!));
  const foot = (label = "Save changes") => (
    <div className="foot">
      {error && <p className="error" role="alert">{error}</p>}
      {theirs ? (
        <Clash busy={busy} theirs={() => (setWas(theirs), setForm(theirs), setTheirs(null), setError(null))} mine={mine} />
      ) : (
        <button className="btn" disabled={busy}>
          {busy ? "Saving" : label}
        </button>
      )}
    </div>
  );
  return { f, set, foot, submit: (x: FormEvent) => (x.preventDefault(), save(was, f)) };
}

const pick = <T extends object, K extends keyof T>(from: T, ...keys: K[]) => Object.fromEntries(keys.map((k) => [k, from[k]])) as Pick<T, K>;
/** One form over two parts of the event: each box says which part it is in. */
const part = <T extends object>(edit: AppEdit<{ e: unknown; x: T }>) => ({ was: edit.was.x!, now: edit.now.x! });

function NameBoxes({ e, name, nameMr, set, label }: { e: Owned; name: string; nameMr: string; set: (p: { name?: string; nameMr?: string }) => void; label: string }) {
  const lang = e.edit?.secondLang;
  return (
    <>
      <Box label={label}>
        <input className="field" name="name" maxLength={120} autoComplete="off" value={name} onChange={(x) => set({ name: x.target.value })} />
      </Box>
      {lang && (
        <Box label={`In ${SECOND_LANGUAGES[lang].name}`}>
          <input className="field" name="nameMr" lang={lang} maxLength={120} autoComplete="off" value={nameMr} onChange={(x) => set({ nameMr: x.target.value })} />
        </Box>
      )}
    </>
  );
}

const FOODS: [Food, string, string][] = [
  ["both", "Veg and non-veg", "Guests say how many are non-vegetarian"],
  ["veg", "Veg only", "No veg question; everyone counts as veg"],
  ["none", "No food", "Headcount only"],
];

export function Foods({ food, set, label = "Food" }: { food: Food; set: (f: Food) => void; label?: string }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label}>
      <span className="label" aria-hidden>{label}</span>
      <div className="card">
        {FOODS.map(([key, title, note]) => (
          <label key={key} className="row tick">
            <input type="radio" name={name} checked={food === key} onChange={() => set(key)} />
            <span className="grow">
              <span style={{ display: "block" }}>{title}</span>
              <span className="small soft" style={{ display: "block" }}>{note}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function FunctionBoxes({ f, set }: { f: AppFunctionForm; set: (p: Partial<AppFunctionForm>) => void }) {
  return (
    <>
      <div className="two">
        <Box label="Date">
          <input className="field" name="date" type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} />
        </Box>
        <Box label="Starts">
          <input className="field" name="time" type="time" value={f.time} onChange={(x) => set({ time: x.target.value })} />
        </Box>
      </div>
      <Place venue={f.venue} map={f.map} set={set} />
      <Foods food={f.food} set={(food) => set({ food })} />
    </>
  );
}

const Place = ({ venue, map, set }: { venue: string; map: string; set: (p: { venue?: string; map?: string }) => void }) => (
  <>
    <Box label="Where">
      <input className="field" name="venue" maxLength={200} autoComplete="off" value={venue} onChange={(x) => set({ venue: x.target.value })} />
    </Box>
    <Box label="Map link (optional)">
      <input className="field" name="map" type="url" maxLength={500} autoCapitalize="none" autoComplete="off" placeholder="https://maps.app.goo.gl/…" value={map} onChange={(x) => set({ map: x.target.value })} />
    </Box>
  </>
);

const TELL = "If the date or place changes, tell people who have replied. Pangat doesn’t do it for you.";

/** The event's name with its one function, its trip, or (with several functions) on its own. */
export function When({ e, ...page }: FormPage & { e: Owned }) {
  return e.settings.trip ? <TripWhen e={e} {...page} /> : e.settings.functions.length === 1 ? <OneWhen e={e} {...page} /> : <NameOnly e={e} {...page} />;
}

const nameOf = (e: Owned) => pick(e.settings.event, "name", "nameMr");

function NameOnly({ e, ...page }: FormPage & { e: Owned }) {
  const { f, set, foot, submit } = useEdit(e, page, nameOf(e), nameOf, (event) => ({ do: "event", event }));
  return (
    <form className="page" noValidate onSubmit={submit}>
      <Head title="Name" back={page.back} />
      <main>
        <NameBoxes e={e} label="Name guests see" {...f} set={set} />
      </main>
      {foot()}
    </form>
  );
}

function OneWhen({ e, ...page }: FormPage & { e: Owned }) {
  const id = e.settings.functions[0].id;
  const start = (x: Owned) => {
    const fn = x.settings.functions.find((y) => y.id === id);
    return fn ? { e: nameOf(x), x: fn.form } : null;
  };
  const { f, set, foot, submit } = useEdit(e, page, start(e)!, start, (edit) => ({ do: "event", event: { was: edit.was.e!, now: edit.now.e! }, fn: { id, ...part(edit) } }));
  return (
    <form className="page" noValidate onSubmit={submit}>
      <Head title="Date, time and place" back={page.back} />
      <main>
        <NameBoxes e={e} label="Name guests see" {...f.e} set={(p) => set({ e: { ...f.e, ...p } })} />
        <FunctionNames e={e} f={f.x} set={(p) => set({ x: { ...f.x, ...p } })} label="What happens" />
        <FunctionBoxes f={f.x} set={(p) => set({ x: { ...f.x, ...p } })} />
        <p className="small soft">{TELL}</p>
      </main>
      {foot()}
    </form>
  );
}

const FunctionNames = ({ e, f, set, label }: { e: Owned; f: AppFunctionForm; set: (p: Partial<AppFunctionForm>) => void; label: string }) => {
  const lang = e.edit?.secondLang;
  return (
    <div className={lang ? "two" : undefined}>
      <Box label={label}>
        <input className="field" name="fn" maxLength={60} autoComplete="off" placeholder="Dinner" value={f.name} onChange={(x) => set({ name: x.target.value })} />
      </Box>
      {lang && (
        <Box label={`In ${SECOND_LANGUAGES[lang].name}`}>
          <input className="field" name="fnMr" lang={lang} maxLength={60} autoComplete="off" value={f.nameMr} onChange={(x) => set({ nameMr: x.target.value })} />
        </Box>
      )}
    </div>
  );
};

function TripWhen({ e, ...page }: FormPage & { e: Owned }) {
  const start = (x: Owned) => (x.settings.trip ? { e: nameOf(x), x: x.settings.trip } : null);
  const { f, set, foot, submit } = useEdit(e, page, start(e)!, start, (edit) => ({ do: "event", event: { was: edit.was.e!, now: edit.now.e! }, trip: part(edit) }));
  const t = f.x;
  const trip = (p: Partial<AppTripForm>) => set({ x: { ...t, ...p } });
  const length = tripLength(t.first, t.last);
  const before = e.functions.map((fn) => dateOf(fn.startsAt));
  const days = length?.ok ? tripDates(t.first, t.last) : [];
  const day = new Map(e.functions.map((fn) => [fn.id, dateOf(fn.startsAt)]));
  // What happens to replies, before it is saved.
  const notes = days.length
    ? dateChangeNotes(
        before,
        days,
        e.families.map((h) => ({ name: h.name, replied: h.replied.length > 0, yes: e.facts.filter((x) => x.householdId === h.id && x.status === "yes").map((x) => day.get(x.functionId)!) })),
      )
    : [];
  return (
    <form className="page" noValidate onSubmit={submit}>
      <Head title="Dates and what happens" back={page.back} />
      <main>
        <NameBoxes e={e} label="Name guests see" {...f.e} set={(p) => set({ e: { ...f.e, ...p } })} />
        <div className="two">
          <Box label="First day">
            <input className="field" name="first" type="date" value={t.first} onChange={(x) => trip({ first: x.target.value, ...(t.last < x.target.value && { last: x.target.value }) })} />
          </Box>
          <Box label="Last day">
            <input className="field" name="last" type="date" min={t.first} value={t.last} onChange={(x) => trip({ last: x.target.value })} />
          </Box>
        </div>
        <p role="status" className={`small ${length?.ok ? "soft" : "owes"}`}>
          {length?.text ?? "Choose both days."}
          {length?.ok && ". A trip is 2 to 14 days. Replies for days that stay are kept. A new day is unanswered until each family replies again."}
        </p>
        {notes.map((x) => (
          <div key={x.title} className="note block" role="status">
            <p><b>{x.title}</b></p>
            <p>{x.detail}</p>
          </div>
        ))}
        <Plans days={days} plans={t.plans} set={(plans) => trip({ plans })} />
        <Place venue={t.venue} map={t.map} set={trip} />
        <Foods food={t.food} set={(food) => trip({ food })} />
        <p className="small soft">{TELL}</p>
      </main>
      {foot()}
    </form>
  );
}

/** A line for each day; lines stay with their day while the dates change. */
export function Plans({ days, plans, set }: { days: string[]; plans: Record<string, string>; set: (p: Record<string, string>) => void }) {
  if (!days.length) return null;
  return (
    <Section title="What happens each day">
      <div className="stack">
        {days.map((d) => (
          <Box key={d} label={dayOfDate(d)}>
            <input className="field" name={`plan-${d}`} maxLength={MAX_PLAN} autoComplete="off" placeholder="Plan (optional)" value={plans[d] ?? ""} onChange={(x) => set(Object.fromEntries(Object.entries({ ...plans, [d]: x.target.value }).filter(([, v]) => v)))} />
          </Box>
        ))}
      </div>
    </Section>
  );
}

/** One of several functions, or a new one. */
export function FunctionPage({ e, id, ...page }: FormPage & { e: Owned; id?: string }) {
  return id ? <EditFunction e={e} id={id} {...page} /> : <NewFunction e={e} {...page} />;
}

function EditFunction({ e, id, ...page }: FormPage & { e: Owned; id: string }) {
  const start = (x: Owned) => x.settings.functions.find((y) => y.id === id)?.form ?? null;
  const [began] = useState(() => start(e)!);
  const { f, set, foot, submit } = useEdit(e, page, began, start, (edit) => ({ do: "event", fn: { id, ...edit } }));
  const del = useSaving(e.slug, page.put);
  const [sure, setSure] = useState(false);
  const replies = e.families.filter((h) => h.replied.includes(id)).length;
  const invited = e.families.filter((h) => h.functionIds.includes(id)).length;
  const remove = async () => {
    const r = await del.send({ do: "fn-delete", id });
    if (r.ok) page.done(r.event, `Deleted ${began.name}.`);
    else setSure(false);
  };
  return (
    <form className="page" noValidate onSubmit={submit}>
      <Head title={began.name} back={page.back} />
      <main>
        <FunctionNames e={e} f={f} set={set} label="Name" />
        <FunctionBoxes f={f} set={set} />
        <p className="small soft">{TELL}</p>
        {del.error && <p className="error" role="alert">{del.error}</p>}
        {replies ? (
          <p className="small soft">{many(replies, "family has", "families have")} replied for this, so it can’t be deleted.</p>
        ) : sure ? (
          <Sure title={`Delete ${began.name}?`} text={invited ? `${many(invited, "family", "families")} will no longer be invited to it.` : undefined} keep="Keep it" yes={del.busy ? "Deleting" : "Delete function"} busy={del.busy} onKeep={() => setSure(false)} onYes={remove} />
        ) : (
          <p>
            <button type="button" className="btn text bad" onClick={() => setSure(true)}>
              <Trash2 size={20} aria-hidden /> Delete function
            </button>
          </p>
        )}
      </main>
      {foot()}
    </form>
  );
}

function NewFunction({ e, back, put, done }: FormPage & { e: Owned }) {
  const first = e.settings.functions[0]?.form;
  const [f, setForm] = useState<AppFunctionForm>({ name: "", nameMr: "", date: first?.date ?? "", time: "18:00", venue: first?.venue ?? "", map: first?.map ?? "", food: "both" });
  const [inviteAll, setInviteAll] = useState(e.families.length > 0);
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const set = (p: Partial<AppFunctionForm>) => (setError(null), setForm((x) => ({ ...x, ...p })));
  const save = async (x: FormEvent) => {
    x.preventDefault();
    const r = await send({ do: "fn-add", now: f, inviteAll });
    if (r.ok) done(r.event, r.message ?? `Added ${f.name}.`);
  };
  return (
    <form className="page" noValidate onSubmit={save}>
      <Head title="Add a function" back={back} />
      <main>
        <FunctionNames e={e} f={f} set={set} label="Name" />
        <FunctionBoxes f={f} set={set} />
        {e.families.length > 0 && (
          <div className="card">
            <label className="row low tick">
              <input type="checkbox" checked={inviteAll} onChange={(x) => setInviteAll(x.target.checked)} />
              <span className="grow">{e.families.length === 1 ? "Invite the one family already on the list" : `Invite all ${n(e.families.length)} families already on the list`}</span>
            </label>
          </div>
        )}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Adding" : "Add function"}</button>
      </div>
    </form>
  );
}

/* ---------- Replies and questions ---------- */

export function Questions({ e, ...page }: FormPage & { e: Owned }) {
  const shown = (v: string) => displayPhone(v) || START;
  const start = (x: Owned): Omit<AppEventForm, "name" | "nameMr"> => ({ ...pick(x.settings.event, "closes", "askArrival", "yes", "pending"), contact: shown(x.settings.event.contact) });
  const sent = (p: Partial<AppEventForm>): Partial<AppEventForm> => ({ ...p, contact: phone(p.contact ?? "") });
  const { f, set, foot, submit } = useEdit(e, page, start(e), start, ({ was, now }) => ({ do: "event", event: { was: sent(was), now: sent(now) } }));
  const rate = (key: "yes" | "pending", label: string) => (
    <label className="row tick" style={{ flexWrap: "wrap" }}>
      <span style={{ flex: "1 1 9rem" }}>{label}</span>
      <span className="count">
        <input className="field pays" name={key} inputMode="numeric" maxLength={3} value={f[key]} onChange={(x) => set({ [key]: x.target.value.replace(/\D/g, "") })} />
        <span aria-hidden style={{ paddingLeft: 8 }}>%</span>
      </span>
    </label>
  );
  return (
    <form className="page" noValidate onSubmit={submit}>
      <Head title="Replies and questions" back={page.back} />
      <main>
        <Box label="Replies close on" hint="After this, only hosts can change replies.">
          <input className="field" name="closes" type="date" value={f.closes} onChange={(x) => set({ closes: x.target.value })} />
        </Box>
        <Box label="Who guests can call" hint="Shown on the reply page once replies close.">
          <input className="field" name="contact" type="tel" maxLength={24} autoComplete="off" value={f.contact} onChange={(x) => set({ contact: x.target.value })} />
        </Box>
        {e.kind !== "trip" && (
          <Section title="What to ask guests">
            <p className="small soft">How many are coming is always asked. Veg or non-veg is asked wherever both are served.</p>
            <div className="card">
              <Switch name="When they will arrive" note="Early, on time or a little late" on={f.askArrival} flip={(askArrival) => set({ askArrival })} />
            </div>
          </Section>
        )}
        <Section title="How “expected” is worked out">
          <p className="small soft">Your own experience beats our guess. Leave these alone unless you know better.</p>
          <div className="card">
            {rate("yes", "Of those who say yes, how many come?")}
            {rate("pending", "Of families that never reply, how many come?")}
          </div>
        </Section>
      </main>
      {foot()}
    </form>
  );
}

/* ---------- Clear a reply ---------- */

export function ClearReply({ e, act }: { e: Owned; act: Act }) {
  const [find, setFind] = useState("");
  const [sure, setSure] = useState<string | null>(null);
  const q = find.trim().toLowerCase();
  const all = e.families.filter((f) => f.replied.length > 0);
  const rows = all.filter((f) => !q || [f.name, f.place, f.mobile].some((x) => x?.toLowerCase().includes(q)));
  return (
    <>
      <p className="soft">For test replies and mistakes. Their link keeps working, and they count as waiting again.</p>
      {all.length > 7 && (
        <div className="find">
          <input type="search" aria-label="Search guests" placeholder="Search guests" value={find} onChange={(x) => setFind(x.target.value)} />
        </div>
      )}
      {!rows.length && <p>{all.length ? "Nobody by that name has replied." : "Nobody has replied yet."}</p>}
      {rows.length > 0 && (
        <div className="card">
          {rows.map((f) => {
            const r = replyOf(e, f);
            const said = r.state === "coming" ? [`${n(r.heads)} coming`, r.when].filter(Boolean).join(", ") : "Can’t come";
            return sure === f.id ? (
              <div key={f.id} className="lined">
                <Sure
                  title={`Clear ${f.name}’s reply?`}
                  text={`They said: ${said}. They go back to waiting, and can reply again with the same link.`}
                  keep="Keep it"
                  yes={act.busy ? "Clearing" : "Clear reply"}
                  busy={act.busy}
                  onKeep={() => setSure(null)}
                  onYes={() => act.run({ do: "clear-reply", id: f.id, seen: seenOf(f.replies ?? []) }, "").then(() => setSure(null))}
                />
              </div>
            ) : (
              <Row
                key={f.id}
                title={f.name}
                sub={said}
                end={
                  <button type="button" className="btn line mini" aria-label={`Clear ${f.name}’s reply`} disabled={act.busy} onClick={() => setSure(f.id)}>
                    Clear
                  </button>
                }
              />
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- Delete the event ---------- */

const SECONDS = 5;

/** Asks, then counts down, as the website does: the last moment to change your mind. */
export function DeleteEvent({ e, gone, invite }: { e: Owned; gone: () => void; invite: () => void }) {
  const [asking, setAsking] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (left === null) return;
    const t = setTimeout(async () => {
      if (left > 1) return setLeft(left - 1);
      setLeft(null);
      setBusy(true);
      const r = await change(e.slug, { do: "delete-event" });
      setBusy(false);
      // An event they can't see any more is a deleted one: an earlier try got through.
      if (r.ok || r.gone) return gone();
      setError(r.error);
      setAsking(false);
    }, 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = e.families.length;
  return (
    <>
      <p>
        Deleted for everyone: {count ? `all ${many(count, "family", "families")} on the guest list, their` : "the guest list,"} replies, costs and bills. Guests’ links stop working.
      </p>
      {e.settings.hosts.length < 2 && (
        <p className="small soft">
          If someone else should run it, <button type="button" className="gets" onClick={invite}>make them a co-owner</button> instead.
        </p>
      )}
      <div className="card pad danger" role={asking ? "alertdialog" : undefined} aria-label={asking ? `Delete ${e.name}?` : undefined}>
        <p className="error">A deleted event can never be recovered.</p>
        {left !== null ? (
          <>
            <p aria-live="polite">Deleting {e.name} in {left}…</p>
            <button type="button" className="btn wide" onClick={() => (setLeft(null), setAsking(false))}>
              Stop, keep the event
            </button>
          </>
        ) : asking || busy ? (
          <>
            <p>Delete {e.name}?</p>
            <div className="acts">
              <button type="button" className="btn line" disabled={busy} onClick={() => setAsking(false)}>
                Keep it
              </button>
              <button type="button" className="btn line bad" disabled={busy} onClick={() => setLeft(SECONDS)}>
                {busy ? "Deleting" : "Yes, delete it"}
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn line bad wide" onClick={() => (setError(null), setAsking(true))}>
            <Trash2 size={20} aria-hidden /> Delete this event
          </button>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export const settable = (e: AppEvent | undefined): Owned | null => (e?.as === "host" && e.settings ? (e as Owned) : null);
