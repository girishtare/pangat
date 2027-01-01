import { ArrowLeft, Minus, Plus, WifiOff } from "lucide-react";
import { useId, type ReactNode } from "react";
import { todayIst } from "@lib/todo";
import { MAX_HEADS } from "@lib/types";
import { shortStamp, shortTime } from "@lib/when";
import type { Loaded } from "./api";

export const n = (v: number) => v.toLocaleString("en-IN");
export const many = (v: number, one: string, more: string) => `${n(v)} ${v === 1 ? one : more}`;
/** Only web addresses become links, whatever was typed on the website. */
export const safeUrl = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : null);

export function Head({ title, back, right, tabs }: { title: string; back?: () => void; right?: ReactNode; tabs?: ReactNode }) {
  return (
    <header className="head">
      <div className="bar">
        {back && (
          <button type="button" className="icon" aria-label="Back" onClick={back}>
            <ArrowLeft size={24} aria-hidden />
          </button>
        )}
        <h1>{title}</h1>
        {right}
      </div>
      {tabs}
    </header>
  );
}

export function Tabs<T extends string>({ items, current, pick }: { items: [T, string][]; current: T; pick: (t: T) => void }) {
  return (
    <nav className="tabs" aria-label="Event">
      {items.map(([key, label]) => (
        <button key={key} type="button" className="tab" aria-current={key === current ? "page" : undefined} onClick={() => pick(key)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

export function Chips<T extends string>({ label, items, current, pick }: { label: string; items: [T, string][]; current: T; pick: (t: T) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {items.map(([key, text]) => (
        <button key={key} type="button" className="chip" aria-pressed={key === current} onClick={() => pick(key)}>
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}

/** A number with a button either side. `none`: what 0 is called. */
export function Stepper({ label, hint, value, min = 0, max = MAX_HEADS, none, change, less = "one less", more = "one more" }: { label: ReactNode; hint?: ReactNode; value: number; min?: number; max?: number; none?: string; change: (v: number) => void; less?: string; more?: string }) {
  const id = useId();
  return (
    <div className="row low step" role="group" aria-labelledby={id}>
      <span className="grow">
        <span id={id} style={{ display: "block" }}>{label}</span>
        {hint && <span className="small soft" style={{ display: "block" }}>{hint}</span>}
      </span>
      <button type="button" className="icon" aria-label={less} disabled={value <= min} onClick={() => change(value - 1)}>
        <Minus size={20} aria-hidden />
      </button>
      <b className="num" aria-live="polite">{value === 0 && none ? none : value}</b>
      <button type="button" className="icon" aria-label={more} disabled={value >= max} onClick={() => change(value + 1)}>
        <Plus size={20} aria-hidden />
      </button>
    </div>
  );
}

/** A small counter inside a row; `name` says what it counts. */
export const Count = ({ name, value, min, max, change }: { name: string; value: number; min: number; max: number; change: (v: number) => void }) => (
  <span className="count" role="group" aria-label={name}>
    <button type="button" className="icon" aria-label={`One fewer: ${name}`} disabled={value <= min} onClick={() => change(value - 1)}>
      <Minus size={20} aria-hidden />
    </button>
    <b className="num" aria-live="polite">{value}</b>
    <button type="button" className="icon" aria-label={`One more: ${name}`} disabled={value >= max} onClick={() => change(value + 1)}>
      <Plus size={20} aria-hidden />
    </button>
  </span>
);

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sect">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Row({ lead, title, sub, end, onClick, href, low }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void; href?: string; low?: boolean }) {
  const inside = (
    <>
      {lead}
      <span className="grow">
        <span style={{ display: "block" }}>{title}</span>
        {sub && <span className="small soft" style={{ display: "block" }}>{sub}</span>}
      </span>
      {end && <span className="end">{end}</span>}
    </>
  );
  const cls = `row${low ? " low" : ""}`;
  if (href) return <a className={cls} href={href}>{inside}</a>;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {inside}
    </button>
  ) : (
    <div className={cls}>{inside}</div>
  );
}

export const Avatar = ({ name, on = true }: { name: string; on?: boolean }) => (
  <span className={`avatar${on ? " on" : ""}`} aria-hidden>
    {[...name.trim()][0]?.toUpperCase() ?? "?"}
  </span>
);

const when = (at: string) => (todayIst(Date.parse(at)) === todayIst() ? shortTime(at) : shortStamp(at));

/** Above a page whose last refresh failed: what they see is from earlier. */
export function Stale({ from }: { from: Omit<Loaded<unknown>, "put"> }) {
  if (!from.at || !from.problem) return null;
  return (
    <div className="note" role="status">
      <WifiOff size={20} aria-hidden />
      <p>
        {from.problem === "none" ? "You’re offline." : "This couldn’t be updated just now."} This is what was saved at {when(from.at)}.
      </p>
    </div>
  );
}

/** At the foot of a page: how fresh it is, and a way to look again. */
export function Updated({ from }: { from: Omit<Loaded<unknown>, "put"> }) {
  if (!from.at) return null;
  return (
    <p className="small soft" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      Updated {when(from.at)}
      <button type="button" className="btn text" disabled={from.busy} onClick={from.again}>
        {from.busy ? "Updating" : "Update now"}
      </button>
    </p>
  );
}

/** Nothing to show yet: loading, or why not. */
export function Nothing({ from }: { from: Omit<Loaded<unknown>, "put"> }) {
  if (from.busy && !from.problem) return <p className="soft" role="status">Loading…</p>;
  return (
    <div className="card pad" role="alert">
      <p>{from.problem === "gone" ? from.message : from.problem === "none" ? "You’re offline, and this hasn’t been opened on this phone before." : "This couldn’t be loaded just now."}</p>
      {from.problem !== "gone" && (
        <p style={{ paddingTop: 12 }}>
          <button type="button" className="btn tonal" disabled={from.busy} onClick={from.again}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}

/** A box to type in, with its name above and a hint below. */
export const Box = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <label>
    <span className="label">{label}</span>
    {children}
    {hint && <span className="hint">{hint}</span>}
  </label>
);

/** The question opens near the foot of a page, so bring all of it above the Save button. */
const show = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center" });
};

/** Asks before something that can't be undone. */
export function Sure({ title, text, keep, yes, busy, onKeep, onYes }: { title: string; text?: ReactNode; keep: string; yes: string; busy: boolean; onKeep: () => void; onYes: () => void }) {
  return (
    <div className="card pad" role="alertdialog" aria-label={title} tabIndex={-1} ref={show}>
      <p style={{ fontWeight: 500 }}>{title}</p>
      {text && <p className="soft">{text}</p>}
      <div className="acts" style={{ paddingTop: 12 }}>
        <button type="button" className="btn line" disabled={busy} onClick={onKeep}>
          {keep}
        </button>
        <button type="button" className="btn line bad" disabled={busy} onClick={onYes}>
          {yes}
        </button>
      </div>
    </div>
  );
}

/** Back from a form with something typed in it. */
export const Leave = ({ stay, go }: { stay: () => void; go: () => void }) => (
  <div className="over" onClick={(x) => x.target === x.currentTarget && stay()}>
    <Sure title="Leave without saving?" text="What you changed here isn’t saved." keep="Stay here" yes="Leave" busy={false} onKeep={stay} onYes={go} />
  </div>
);

/** Someone else saved the same thing while this form was open: theirs, or this one over it. */
export const Clash = ({ busy, theirs, mine }: { busy: boolean; theirs: () => void; mine: () => void }) => (
  <>
    <button type="button" className="btn line" disabled={busy} onClick={theirs}>
      Show theirs
    </button>
    <button type="button" className="btn" disabled={busy} onClick={mine}>
      Save mine instead
    </button>
  </>
);
