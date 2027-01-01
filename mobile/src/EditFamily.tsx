import { Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { AppChange, AppFamily, AppFamilyForm, AppHostEvent } from "@lib/appApi";
import { SECOND_LANGUAGES } from "@lib/languages";
import { displayPhone } from "@lib/outreach";
import { change } from "./api";
import type { FormPage } from "./Reply";
import { Chips, Head, Section, Stepper } from "./ui";

// Adding a family and editing one. The website does the checking.

const START = "+91 ";
/** As typed, without the spaces; only the country code is no number at all. */
const phone = (typed: string) => {
  const v = typed.replace(/[^\d+]/g, "");
  return v.replace(/\+/g, "").length < 4 ? "" : v;
};

const Box = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <label>
    <span className="label">{label}</span>
    {children}
    {hint && <span className="hint">{hint}</span>}
  </label>
);

/** Only asked where there is a choice: groups at a birthday or housewarming, functions when there are several. */
function Choices({ e, f, set, locked = [] }: { e: AppHostEvent; f: AppFamilyForm; set: (p: Partial<AppFamilyForm>) => void; locked?: string[] }) {
  const groups = e.kind === "get_together" || e.kind === "trip" ? [] : e.edit!.groups;
  return (
    <>
      {groups.length > 0 && (
        <Section title="Group">
          <Chips label="Group" items={[["", "None"], ...groups.map((g): [string, string] => [g.id, g.name])]} current={f.groupId} pick={(groupId) => set({ groupId })} />
        </Section>
      )}
      {e.kind !== "trip" && e.functions.length > 1 && (
        <Section title="Invited to">
          <div className="card">
            {e.functions.map((fn) => (
              <label key={fn.id} className="row low tick">
                <input
                  type="checkbox"
                  checked={f.functionIds.includes(fn.id)}
                  disabled={locked.includes(fn.id)}
                  onChange={(x) => set({ functionIds: (x.target.checked ? [...f.functionIds, fn.id] : f.functionIds.filter((i) => i !== fn.id)).sort() })}
                />
                <span className="grow">
                  {fn.name}
                  {locked.includes(fn.id) && <span className="small soft"> (replied)</span>}
                </span>
              </label>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

export function AddFamily({ e, back, put, done }: FormPage & { e: AppHostEvent }) {
  const empty: AppFamilyForm = { name: "", nameMr: "", mobile: START, email: "", place: "", lang: "both", count: "2", notes: "", groupId: "", functionIds: e.functions.map((x) => x.id).sort() };
  const [f, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const set = (p: Partial<AppFamilyForm>) => (setError(null), setForm((was) => ({ ...was, ...p })));
  const save = async (another: boolean) => {
    if (!f.name.trim()) return setError("Type a name first."), first.current?.focus();
    setBusy(true);
    setError(null);
    setAdded(null);
    const r = await change(e.slug, { do: "add", now: { ...f, mobile: phone(f.mobile) } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (!another) return done(r.event, `Added ${f.name.trim()}.`);
    put(r.event);
    setAdded(f.name.trim());
    // Who they are goes; the group and functions are often the same for the next.
    setForm({ ...empty, groupId: f.groupId, functionIds: f.functionIds });
    first.current?.focus();
  };
  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), save(false))}>
      <Head title="Add a family" back={back} />
      <main>
        {added && <p className="note good" role="status">Added {added}.</p>}
        <Box label="Name" hint="One entry per family, for example Sameer">
          <input ref={first} className="field" name="name" maxLength={120} autoCapitalize="words" autoComplete="off" value={f.name} onChange={(x) => set({ name: x.target.value })} />
        </Box>
        <Box label="Mobile" hint="For WhatsApp">
          <input className="field" name="mobile" type="tel" maxLength={24} autoComplete="off" value={f.mobile} onChange={(x) => set({ mobile: x.target.value })} />
        </Box>
        {e.edit!.emails && (
          <Box label="Email" hint="Optional. Lets them in straight away when they sign in.">
            <input className="field" name="email" inputMode="email" autoCapitalize="none" autoComplete="off" value={f.email} onChange={(x) => set({ email: x.target.value })} />
          </Box>
        )}
        <div className="card">
          <Stepper label="How many people?" hint="A note for you. They can still reply with more." value={Number(f.count)} none="–" change={(v) => set({ count: v ? String(v) : "" })} />
        </div>
        <Choices e={e} f={f} set={set} />
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="btn line" disabled={busy} onClick={() => save(true)}>
          Save, add another
        </button>
        <button className="btn" disabled={busy}>
          {busy ? "Saving" : "Save"}
        </button>
      </div>
    </form>
  );
}

/** The question opens near the foot of the form, so bring all of it above the Save button. */
const show = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center" });
};

export function EditFamily({ e, f: family, back, put, done }: FormPage & { e: AppHostEvent; f: AppFamily }) {
  const shown = (x: AppFamilyForm): AppFamilyForm => ({ ...x, mobile: displayPhone(x.mobile) || START });
  const [was, setWas] = useState(family.form!);
  const [f, setForm] = useState(() => shown(family.form!));
  const [replied, setReplied] = useState(family.replied);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The family as someone else left it while this was open. */
  const [theirs, setTheirs] = useState<AppFamilyForm | null>(null);
  const [sure, setSure] = useState(false);
  const second = e.edit!.secondLang && SECOND_LANGUAGES[e.edit!.secondLang];
  const set = (p: Partial<AppFamilyForm>) => (setError(null), setForm((x) => ({ ...x, ...p })));
  const text = (key: "name" | "nameMr" | "mobile" | "email" | "place" | "notes") => ({ className: "field", name: key, value: f[key], autoComplete: "off", onChange: (x: { target: { value: string } }) => set({ [key]: x.target.value }) });

  const run = async (c: AppChange, saved: string, steps?: number) => {
    setBusy(true);
    setError(null);
    setTheirs(null);
    const r = await change(e.slug, c);
    setBusy(false);
    if (r.ok) return done(r.event, saved, steps);
    setError(r.error);
    setSure(false);
    if (!r.changed || !r.event) return;
    put(r.event);
    const now = r.event.as === "host" ? r.event.families.find((x) => x.id === family.id) : undefined;
    if (now) setReplied(now.replied);
    if (now && c.do === "edit") setTheirs(now.form!);
  };
  const save = (from: AppFamilyForm) => run({ do: "edit", id: family.id, was: from, now: { ...f, mobile: f.mobile === shown(was).mobile ? was.mobile : phone(f.mobile) } }, "Saved.");

  return (
    <form className="page" noValidate onSubmit={(x: FormEvent) => (x.preventDefault(), save(was))}>
      <Head title="Edit details" back={back} />
      <main>
        <Box label="Name">
          <input {...text("name")} maxLength={120} />
        </Box>
        {second && (
          <Box label={`In ${second.name}`}>
            <input {...text("nameMr")} lang={e.edit!.secondLang!} maxLength={120} />
          </Box>
        )}
        <Box label="Mobile" hint="For WhatsApp">
          <input {...text("mobile")} type="tel" maxLength={24} />
        </Box>
        {e.edit!.emails && (
          <Box label="Email" hint="Lets them in when they sign in. For two people, put a comma between.">
            <input {...text("email")} inputMode="email" autoCapitalize="none" />
          </Box>
        )}
        <Box label="Location (optional)">
          <input {...text("place")} maxLength={80} />
        </Box>
        {second && (
          <Section title="Their message and reply page open in">
            <Chips label="Language" items={[["both", "Both"], ["mr", second.name], ["en", "English"]]} current={f.lang} pick={(lang) => set({ lang })} />
          </Section>
        )}
        <Choices e={e} f={f} set={set} locked={replied} />
        <div className="card">
          <Stepper label="Guest count" hint="A note for you. They can still reply with more." value={Number(f.count)} none="–" change={(v) => set({ count: v ? String(v) : "" })} />
        </div>
        <Box label="Notes (optional)">
          <textarea {...text("notes")} maxLength={500} />
        </Box>
        {replied.length ? (
          <p className="small soft">They have replied, so they can’t be deleted. Mark them as not coming instead.</p>
        ) : sure ? (
          <div className="card pad" role="alertdialog" aria-label="Delete family?" tabIndex={-1} ref={show}>
            <p style={{ fontWeight: 500 }}>Delete {family.name} from the guest list?</p>
            <p className="soft">Their link stops working for good. To correct a name or a mobile, edit it here instead.</p>
            <div className="acts" style={{ paddingTop: 12 }}>
              <button type="button" className="btn line" disabled={busy} onClick={() => setSure(false)}>
                Keep them
              </button>
              <button type="button" className="btn line bad" disabled={busy} onClick={() => run({ do: "delete", id: family.id }, `Deleted ${family.name}.`, 2)}>
                {busy ? "Deleting" : "Delete family"}
              </button>
            </div>
          </div>
        ) : (
          <p>
            <button type="button" className="btn text bad" onClick={() => setSure(true)}>
              <Trash2 size={20} aria-hidden /> Delete family
            </button>
          </p>
        )}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        {theirs ? (
          <>
            <button type="button" className="btn line" disabled={busy} onClick={() => (setWas(theirs), setForm(shown(theirs)), setTheirs(null), setError(null))}>
              Show theirs
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => save({ ...theirs, ...unchanged(was, f, theirs, shown(was).mobile) })}>
              Save mine instead
            </button>
          </>
        ) : (
          <button className="btn" disabled={busy}>
            {busy && !sure ? "Saving" : "Save details"}
          </button>
        )}
      </div>
    </form>
  );
}

/** What this form left alone stays "left alone", so saving over someone keeps the rest of their changes. */
function unchanged(was: AppFamilyForm, f: AppFamilyForm, theirs: AppFamilyForm, mobile: string): Partial<AppFamilyForm> {
  const keys = (Object.keys(theirs) as (keyof AppFamilyForm)[]).filter((k) => (k === "mobile" ? f.mobile === mobile : String(f[k]) === String(was[k])));
  return Object.fromEntries(keys.map((k) => [k, was[k]]));
}
