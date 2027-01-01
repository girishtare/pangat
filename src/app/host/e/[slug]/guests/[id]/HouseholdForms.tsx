"use client";

import InviteByField from "../InviteByField";
import FoodChoice from "./FoodChoice";
import EmailField from "../EmailField";
import GroupPicker, { type GroupChoice } from "../GroupPicker";
import PhoneInput from "../../../../../ui/PhoneInput";
import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSecondLang } from "../../../../../ui/SecondLang";
import { useMarathiSuggest } from "../../../../../ui/useMarathiSuggest";
import { announceSaved, closeIfOpenedAsTab } from "../../../../../ui/tabSync";
import { ArrowLeft, Check, Copy, Languages, Save, Trash } from "lucide-react";
import type { Side } from "@/lib/types";
import { Alert } from "../../../../../ui/kit";
import { recordReply, removeHousehold, saveHousehold, type FormState } from "./actions";
import { useFormAction } from "../../../../../ui/useFormAction";
import { SIDE_NAME } from "@/lib/sides";

const MAX = 30;

/** After a save: refresh the Guest list in the other tab, and close this one if it was opened as a new tab (owner, 19 Nov). */
export function useAfterSave(slug: string, state: FormState | null) {
  useEffect(() => {
    if (!state?.ok) return;
    announceSaved(slug);
    // A moment to see "Saved" before the tab goes.
    const t = setTimeout(closeIfOpenedAsTab, 600);
    return () => clearTimeout(t);
  }, [slug, state]);
}

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  return <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>;
}

export function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${path}`);
          setCopied("yes");
        } catch {
          setCopied("failed");
        }
        setTimeout(() => setCopied(null), 2500);
      }}
    >
      {copied === "yes" ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
      <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy guest link"}</span>
    </button>
  );
}

export interface ReplyFn {
  id: string;
  name: string;
  when: string;
  catered: boolean;
  vegOnly: boolean;
  current: { status: "yes" | "no"; heads: number; veg: number; arrivalSlot: string | null } | null;
}

function ReplyRow({ f, one }: { f: ReplyFn; one: boolean }) {
  const [coming, setComing] = useState<"yes" | "no" | "">(f.current?.status ?? "");
  const [heads, setHeads] = useState(f.current?.status === "yes" ? f.current.heads : one ? 1 : 2);
  // A new reply starts at 0 non-veg (everyone veg), as on the guest page (owner, 20 Nov).
  const [veg, setVeg] = useState(f.current?.status === "yes" ? f.current.veg : one ? 1 : 2);
  const titleId = useId();
  const num = "input min-h-12 w-full min-w-0 px-3 text-base font-bold tabular-nums sm:w-20";
  return (
    <div role="group" aria-labelledby={titleId} className="min-w-0 rounded-xl bg-sand-soft p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p id={titleId} className="wrap-names font-semibold text-ink">
          {f.name} · {f.when}
        </p>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <label className="choice relative min-h-11 px-3 sm:px-4">
            <input type="radio" name={`coming_${f.id}`} value="yes" checked={coming === "yes"} onChange={() => setComing("yes")} />
            {coming === "yes" && <Check className="h-4 w-4" aria-hidden="true" />}
            Coming
          </label>
          <label className="choice choice-no relative min-h-11 px-3 sm:px-4">
            <input type="radio" name={`coming_${f.id}`} value="no" checked={coming === "no"} onChange={() => setComing("no")} />
            {coming === "no" && <Check className="h-4 w-4" aria-hidden="true" />}
            Can&apos;t come
          </label>
        </div>
      </div>
      {coming === "yes" && (
        <div className="mt-3 space-y-3">
          {one && (
            <>
              <input type="hidden" name={`heads_${f.id}`} value={1} />
              <input type="hidden" name={`veg_${f.id}`} value={veg} />
              {f.catered && !f.vegOnly && <FoodChoice name={`food_${f.id}`} nonveg={veg === 0} onChange={(v) => setVeg(v ? 0 : 1)} />}
            </>
          )}
          {!one && <div className="grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap sm:gap-x-6">
            <label className="flex min-w-0 items-center gap-2.5">
              <span className="text-ink-soft">People</span>
              <input
                name={`heads_${f.id}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX}
                required
                value={heads}
                onChange={(e) => {
                  const v = Math.min(MAX, Math.max(1, Number(e.target.value) || 1));
                  // The non-veg count stays; the veg count takes the change.
                  setVeg((old) => Math.max(0, v - (heads - old)));
                  setHeads(v);
                }}
                className={num}
              />
            </label>
            {f.catered && !f.vegOnly && (
              // Non-veg is asked, veg follows (owner, 20 Nov); the form still sends the veg count.
              <label className="flex min-w-0 items-center gap-2.5">
                <span className="text-ink-soft">Non-veg</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={heads}
                  value={heads - veg}
                  onChange={(e) => setVeg(heads - Math.min(heads, Math.max(0, Number(e.target.value) || 0)))}
                  className={num}
                />
                <input type="hidden" name={`veg_${f.id}`} value={veg} />
                <span className="hidden text-sm text-ink-soft sm:inline">veg {veg}</span>
              </label>
            )}
          </div>}
          {!one && f.catered && !f.vegOnly && <p className="text-sm text-ink-soft sm:hidden">Veg: {veg}</p>}
          {f.catered && f.vegOnly && <p className="text-sm text-ink-soft">{one ? "Veg only." : "Veg only: everyone counts as veg."}</p>}
          <fieldset className="grid grid-cols-3 items-center gap-2 sm:flex sm:flex-wrap">
            <legend className="sr-only">Arrival</legend>
            <span className="col-span-3 text-ink-soft sm:mr-1" aria-hidden="true">
              Arrival:
            </span>
            {(
              [
                ["early", "Early"],
                ["on_time", "On time"],
                ["late", "A little late"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="choice choice-sky relative min-h-11 px-2 text-[0.9375rem] leading-tight sm:px-3.5">
                <input type="radio" name={`arrival_${f.id}`} value={value} defaultChecked={(f.current?.arrivalSlot ?? "on_time") === value} />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}

export function ReplyForm({ slug, id, functions, one = false }: { slug: string; id: string; functions: ReplyFn[]; /** The invitation is only for one person. */ one?: boolean }) {
  const [state, action, pending] = useFormAction(recordReply.bind(null, slug, id), { keep: true });
  useAfterSave(slug, state);
  // React resets a form after its action runs, which would put the radios back to
  // the first-loaded reply. Keying the rows on the saved reply remounts them with
  // what the server now holds.
  const saved = functions.map((f) => `${f.id}:${f.current?.status ?? ""}:${f.current?.heads ?? ""}:${f.current?.veg ?? ""}:${f.current?.arrivalSlot ?? ""}`).join(",");
  return (
    <form onSubmit={action} className="space-y-4">
      <div key={saved} className="space-y-4">
        {functions.map((f) => (
          <ReplyRow key={f.id} f={f} one={one} />
        ))}
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary min-h-[52px] w-full text-base">
        {pending ? "Saving…" : "Save reply on their behalf"}
      </button>
    </form>
  );
}

export function DetailsForm(props: {
  slug: string;
  id: string;
  hostSide: Side | null;
  side: Side | null;
  /** Set for events without sides: groups instead, and no "send the invitation by". */
  party?: { groups: GroupChoice[]; selected: string | null; person: boolean; one: boolean };
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  /** On the events people sign in to. */
  emails?: string[];
  softCap: number | null;
  location: string | null;
  notes: string | null;
  lang: "both" | "en" | "mr";
  inviteBy: { card: boolean; wa: boolean };
  functions: { id: string; name: string; invited: boolean; replied: boolean }[];
  /** The event's places as typed, and their Marathi (Places in Marathi). */
  places: string[];
  placesMr: Record<string, string>;
  isOwner: boolean;
}) {
  const [state, action, pending] = useFormAction(saveHousehold.bind(null, props.slug, props.id), { keep: true });
  const router = useRouter();
  const then = useRef<"stay" | "back">("stay");
  const form = useRef<HTMLFormElement>(null);
  const second = useSecondLang();
  const s = useMarathiSuggest();
  const listId = useId();
  const field = (n: string) => form.current?.elements.namedItem(n) as HTMLInputElement | null;

  // After a save: refresh the Guest list elsewhere; close this tab if it was opened from the list;
  // "Save and back" in the same tab goes back to the list.
  useEffect(() => {
    if (!state?.ok) return;
    announceSaved(props.slug);
    const back = then.current === "back";
    const t = setTimeout(() => {
      if (!closeIfOpenedAsTab() && back) router.push(`/host/e/${props.slug}/guests`);
    }, back ? 300 : 600);
    return () => clearTimeout(t);
    // Once per save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    then.current = submitter instanceof HTMLButtonElement && submitter.value === "back" ? "back" : "stay";
    action(e);
  };

  // A place already used in this event: fill its Marathi, if the box is empty.
  const fillPlace = () => {
    const en = field("location")?.value.trim() ?? "";
    const mr = field("locationMr");
    if (en && mr && !mr.value.trim() && props.placesMr[en]) mr.value = props.placesMr[en];
  };
  const suggestBoth = () =>
    s.suggest(
      [
        { kind: "household", english: field("nameEn")?.value ?? "", input: field("nameMr") },
        { kind: "place", english: field("location")?.value ?? "", input: field("locationMr") },
      ],
      { onlyEmpty: true, emptyMessage: "Type the English name or location first." },
    );
  const sub = "mb-1 block text-sm text-ink-soft";
  const forget = (e: FormEvent<HTMLInputElement>) => e.nativeEvent.isTrusted && s.canUndo && s.forgetUndo();

  return (
    <form id="household-details" ref={form} onSubmit={onSubmit} className="space-y-3">
      <fieldset className="min-w-0">
        <legend className="label">Name</legend>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <label className="block">
            <span className={sub}>In English</span>
            <input name="nameEn" required maxLength={120} defaultValue={props.nameEn} aria-label="Name in English" className="input" />
          </label>
          <label data-mr className="block">
            <span className={sub}>In {second.name}</span>
            <input name="nameMr" lang={second.code} maxLength={120} defaultValue={props.nameMr ?? ""} aria-label={`Name in ${second.name}`} className="input" onInput={forget} />
          </label>
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="label">
          Location <span className="font-normal text-ink-soft">(where they stay)</span>
        </legend>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <label className="block">
            <span className={sub}>In English</span>
            <input
              name="location"
              maxLength={80}
              list={listId}
              autoComplete="off"
              defaultValue={props.location ?? ""}
              aria-label="Location in English"
              className="input"
              placeholder="e.g. Borivali, Mumbai"
              onChange={fillPlace}
              onBlur={fillPlace}
            />
            <datalist id={listId}>
              {props.places.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label data-mr className="block">
            <span className={sub}>In {second.name}</span>
            <input
              name="locationMr"
              lang={second.code}
              maxLength={80}
              defaultValue={props.location ? (props.placesMr[props.location] ?? "") : ""}
              aria-label={`Location in ${second.name}`}
              className="input"
              placeholder={second.code === "hi" ? "जैसे बोरीवली, मुंबई" : "उदा. बोरिवली, मुंबई"}
              onInput={forget}
            />
            {!props.isOwner && <span className="hint mt-1 block">Only the owner can save a new {second.name} place.</span>}
          </label>
        </div>
      </fieldset>

      <div data-mr className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <span className="hint hidden sm:block">Fills both {second.name} boxes from the English. Check before you save.</span>
        <button type="button" onClick={suggestBoth} disabled={s.pending} className="btn btn-secondary min-h-11 w-full shrink-0 sm:w-auto">
          <Languages className="h-5 w-5" aria-hidden="true" />
          {s.pending ? "Suggesting…" : `Suggest ${second.name}`}
        </button>
      </div>
      {s.note && (
        <p role={s.note.ok ? "status" : "alert"} className={`text-sm sm:text-right ${s.note.ok ? "text-ink-soft" : "text-danger"}`}>
          {s.note.text}{" "}
          {s.note.ok && s.canUndo && (
            <button type="button" onClick={s.undo} className="inline-flex min-h-11 items-center font-bold text-kumkum underline underline-offset-2">
              Undo
            </button>
          )}
        </p>
      )}

      <hr className="border-line" />

      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {props.party ? (
          !props.party.person && (
            <div className="xl:col-span-2 2xl:col-span-1">
              <GroupPicker slug={props.slug} groups={props.party.groups} selected={props.party.selected} isOwner={props.isOwner} />
            </div>
          )
        ) : props.hostSide ? (
          <div className="xl:col-span-2 2xl:col-span-1">
            <p className="label">Side</p>
            <p className="flex min-h-11 items-center">{SIDE_NAME[props.side!]}</p>
          </div>
        ) : (
          <fieldset className="min-w-0 xl:col-span-2 2xl:col-span-1">
            <legend className="label">Side</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="choice relative min-h-11">
                <input type="radio" name="side" value="bride" defaultChecked={props.side === "bride"} /> {SIDE_NAME.bride}
              </label>
              <label className="choice relative min-h-11">
                <input type="radio" name="side" value="groom" defaultChecked={props.side === "groom"} /> {SIDE_NAME.groom}
              </label>
            </div>
          </fieldset>
        )}
        <label className="block min-w-0 xl:col-span-2 2xl:col-span-1">
          <span className="label">
            Mobile <span className="font-normal text-ink-soft">(for WhatsApp; blank if none)</span>
          </span>
          <PhoneInput name="mobile" label="Mobile" defaultValue={props.mobile} />
        </label>
        {props.emails && <EmailField value={props.emails} />}

        <fieldset data-mr className="min-w-0">
          <legend className="label">
            Language <span className="font-normal text-ink-soft">({props.party ? "WhatsApp, reply page" : "slip, WhatsApp, reply page"})</span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["mr", second.own, second.code],
                ["en", "English", undefined],
                ["both", "Both", undefined],
              ] as const
            ).map(([value, label, l]) => (
              <label key={value} className="choice relative min-h-11">
                <input type="radio" name="lang" value={value} defaultChecked={props.lang === value} /> <span lang={l}>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {!props.party && <InviteByField card={props.inviteBy.card} wa={props.inviteBy.wa} hint={false} />}
      </div>

      {props.party && props.functions.length === 1 && <input type="hidden" name="functions" value={props.functions[0].id} />}
      <fieldset className={props.party && props.functions.length === 1 ? "hidden" : "min-w-0"} disabled={!!props.party && props.functions.length === 1}>
        <legend className="label">Invited to</legend>
        <div className="flex flex-wrap gap-2">
          {props.functions.map((f) => (
            <label key={f.id} className="choice choice-check min-h-11" title={f.replied ? "They have replied for this function" : undefined}>
              <input type="checkbox" name="functions" value={f.id} defaultChecked={f.invited} disabled={f.replied} />
              {f.name}
              {f.replied && <span className="text-xs font-normal">(replied)</span>}
            </label>
          ))}
        </div>
        {props.functions.some((f) => f.replied) && <p className="hint mt-1">Functions they have replied to stay ticked.</p>}
      </fieldset>

      <div className={`grid gap-x-4 gap-y-3 ${props.party?.one ? "" : "sm:grid-cols-[10rem_minmax(0,1fr)]"}`}>
        {!props.party?.one && <label className="block">
          <span className="label">
            Guest Count <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input name="cap" type="number" min={1} max={30} defaultValue={props.softCap ?? ""} className="input" />
        </label>}
        <label className="block min-w-0">
          <span className="label">
            Comments / Notes <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input name="notes" maxLength={500} defaultValue={props.notes ?? ""} className="input" />
        </label>
      </div>

      <Message state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary min-h-11 w-full sm:w-auto">
        <Save className="h-5 w-5" aria-hidden="true" />
        {pending && then.current === "stay" ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

/**
 * The link back to the Guest list, at the top of the household page (owner,
 * 19 Nov): it saves the details first, like "Save details", then goes back
 * (or closes this tab when it was opened from the list).
 */
export function SaveAndBack() {
  return (
    <button
      type="submit"
      form="household-details"
      name="then"
      value="back"
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-kumkum hover:text-kumkum-dark"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Save and back to Guest list
    </button>
  );
}

export function DeleteHousehold({ slug, id, name, replied, party = false }: { slug: string; id: string; name: string; replied: boolean; party?: boolean }) {
  const [state, action, pending] = useActionState(removeHousehold.bind(null, slug, id), null);
  return (
    <form
      action={action}
      className="card flex flex-wrap items-center justify-between gap-3 border-danger/30 p-[18px] sm:p-[22px]"
      onSubmit={(e) => {
        // Slips are printed and with guests (owner, 12 Nov): a deleted household's QR and code stop working for good,
        // and adding them again makes a new code that isn't on their slip.
        if (
          !confirm(
            party
              ? `Delete ${name} from the guest list?\n\nTheir link and short code stop working for good.\n\nTo correct a name, mobile or functions, edit their details instead: the link keeps working.`
              : `Delete ${name} from the guest list?\n\nIf they have a printed slip, its QR code and short code stop working for good. Adding them again makes a new code that isn't on their slip.\n\nTo correct a name, mobile or functions, use Edit instead: the slip keeps working.`,
          )
        )
          e.preventDefault();
      }}
    >
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="text-base font-semibold text-ink">{party ? "Delete family" : "Delete household"}</h2>
        <p className="mt-0.5 text-sm text-ink-soft">
          {replied
            ? "Not possible: they have replied, so they can't be deleted. Mark them as not coming instead."
            : party
              ? "Their link and short code stop working for good. To correct details, use Details above: their link keeps working."
              : "Their link, printed QR code and short code stop working for good. To correct details, use Details and invitations above: their slip keeps working."}
        </p>
      </div>
      <button type="submit" disabled={pending || replied} className="btn btn-danger">
        <Trash className="h-5 w-5" aria-hidden="true" />
        {pending ? "Deleting…" : party ? "Delete family" : "Delete household"}
      </button>
      <Message state={state} />
    </form>
  );
}
