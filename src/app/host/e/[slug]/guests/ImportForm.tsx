"use client";

import { useSecondLang } from "../../../../ui/SecondLang";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { entryWords } from "@/lib/inviteFor";
import { dropRows, editRows, type FixField, type RowResult, type SheetCheck } from "@/lib/guestlist";
import { Check, Download, Upload } from "lucide-react";
import { Alert } from "../../../../ui/kit";
import { checkImport, readSpreadsheet, saveImport } from "./actions";
import { addGroup } from "./groupActions";

const MAX_UPLOAD_BYTES = 900_000;

export default function ImportForm({
  slug,
  party,
  englishOnly = false,
}: {
  slug: string;
  /** No second language: the paste example has no Marathi or Language column. */
  englishOnly?: boolean;
  /** Set for events without sides: families and groups, and rows are corrected here. */
  party?: { groups: string[]; isOwner: boolean; several: boolean; /** One row per person, with no guest count. */ one?: boolean };
}) {
  const second = useSecondLang();
  const noun = party ? entryWords(!!party.one) : ["household", "households"];
  const [edits, setEdits] = useState<Record<number, Partial<Record<FixField, string>>>>({});
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [source, setSource] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ text: string; check: SheetCheck } | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const current = checked && checked.text === text ? checked.check : null;
  const canSave = !!current && !current.problem && current.counts.error === 0 && current.counts.new > 0;

  const runCheck = async (value: string) => {
    const r = await checkImport(slug, value);
    if (!r.ok) setMessage({ kind: "error", text: r.error });
    else setChecked({ text: value, check: r.check });
  };

  const recheck = (next: string) =>
    start(async () => {
      setMessage(null);
      setEdits({});
      setText(next);
      await runCheck(next);
    });
  const onAddGroup = (name: string) =>
    start(async () => {
      setMessage(null);
      const r = await addGroup(slug, name);
      if (!r.ok) setMessage({ kind: "error", text: r.message });
      else await runCheck(text);
    });

  const onCheck = () =>
    start(async () => {
      setMessage(null);
      await runCheck(text);
    });

  const onFile = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      setMessage(null);
      setChecked(null);
      setEdits({});
      if (file.size > MAX_UPLOAD_BYTES) {
        setMessage({ kind: "error", text: "That file is too large. Keep it under 900 KB (about 5,000 rows)." });
        return;
      }
      const name = file.name.toLowerCase();
      let value: string;
      if (/\.(csv|tsv|txt)$/.test(name)) {
        value = await file.text();
      } else {
        const fd = new FormData();
        fd.set("file", file);
        const r = await readSpreadsheet(slug, fd);
        if (!r.ok) {
          setMessage({ kind: "error", text: r.error });
          return;
        }
        value = r.text;
      }
      setText(value);
      setSource(file.name);
      await runCheck(value);
    });
    if (fileInput.current) fileInput.current.value = "";
  };

  const onSave = () =>
    start(async () => {
      const r = await saveImport(slug, text);
      if (!r.ok) {
        setMessage({ kind: "error", text: r.error });
        if (r.check) setChecked({ text, check: r.check });
        return;
      }
      setMessage({
        kind: "ok",
        text: `Added ${r.added} ${noun[r.added === 1 ? 0 : 1]}${r.skipped ? `; ${r.skipped} already in the list were skipped` : ""}.`,
      });
      setText("");
      setSource(null);
      setChecked(null);
      router.refresh();
    });

  const step = (k: number) => (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-kumkum font-display text-[0.9375rem] text-white" aria-hidden="true">
      {k}
    </span>
  );
  const bad = current && party ? current.rows.filter((r) => r.status === "error") : [];
  // On a party the rows to fix are shown with their boxes; the list below is for the rest.
  const problems = current ? current.rows.filter((r) => (r.errors.length > 0 || r.warnings.length > 0) && !(party && r.status === "error")) : [];
  const edit = (line: number, field: FixField, value: string) => setEdits((e) => ({ ...e, [line]: { ...e[line], [field]: value } }));
  const box = (r: RowResult, field: FixField, label: string) => (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      <input className="input" value={edits[r.line]?.[field] ?? r.cells?.[field] ?? ""} onChange={(e) => edit(r.line, field, e.target.value)} />
    </label>
  );

  return (
    <div className="mt-4 space-y-4">
      <ol className="space-y-4">
        <li className="flex items-start gap-3">
          {step(1)}
          <div className="min-w-0">
            <p>
              {party ? (
                <>
                  <b>Download the sheet.</b>
                  {party.several ? ` Pick Yes under each function a ${noun[0]} is invited to.` : ` One row per ${party.one ? "person" : noun[0]}.`}
                </>
              ) : (
                <>
                  <b>Download the template.</b> It has a column for each of this event&apos;s functions: pick Yes under the ones each household is invited to.
                </>
              )}
            </p>
            <a href={`/host/e/${slug}/guests/template`} className="btn btn-secondary mt-2">
              <Download className="h-5 w-5" aria-hidden="true" />
              Download template (.xlsx)
            </a>
          </div>
        </li>
        <li className="flex items-start gap-3">
          {step(2)}
          <p>
            <b>Fill it in</b> in Excel or Google Sheets. One row per {party?.one ? "person" : noun[0]}.
          </p>
        </li>
        <li className="flex items-start gap-3">
          {step(3)}
          <div className="min-w-0 flex-1">
            <p>
              <b>Choose the file.</b> Pangat checks every row before anything is added.
            </p>
            <label className="mt-2 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-sand-deep/60 bg-paper px-4 py-3 text-center">
              <span className="inline-flex items-center gap-2 font-bold text-ink">
                <Upload className="h-5 w-5 shrink-0 text-haldi-deep" aria-hidden="true" />
                {pending ? "Reading…" : source ? `Loaded ${source}` : "Choose file"}
              </span>
              <span className="text-sm text-ink-soft">Excel (.xlsx) or CSV</span>
              <input
                ref={fileInput}
                type="file"
                accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                disabled={pending}
                onChange={(e) => onFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
            <details className="mt-2 text-sm" open={!source && text !== ""}>
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-kumkum">
                Or paste cells copied from your sheet (header row included)
              </summary>
              <textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setSource(null);
                }}
                rows={7}
                aria-label="Pasted guest list"
                placeholder={
                  englishOnly
                    ? party
                      ? "Name\tGroup\tMobile\tLocation\tGuest Count\nJoshi family\tFriends\t98765 43210\tBorivali\t4"
                      : "Name\tSide\tCountry code\tMobile\tLocation\tSend the invitation by\tHaldi\tWedding\tGuest Count\nShri. A. Joshi & family\tbride\t+91 India\t98765 43210\tBorivali\tCard\tYes\tYes\t4"
                    : party
                    ? `Name\t${second.name} name\tGroup\tMobile\tLocation\tGuest Count\nJoshi family\t${second.code === "hi" ? "जोशी परिवार" : "जोशी कुटुंब"}\tFriends\t98765 43210\tBorivali\t4`
                    : "Name\tMarathi name\tSide\tCountry code\tMobile\tLocation\tLanguage\tSend the invitation by\tHaldi\tWedding\tGuest Count\nShri. A. Joshi & family\tश्री. अ. जोशी सहपरिवार\tbride\t+91 India\t98765 43210\tBorivali\tBoth\tCard\tYes\tYes\t4"
                }
                className="input mt-1 font-mono text-sm"
              />
              <button type="button" onClick={onCheck} disabled={pending || !text.trim()} className="btn btn-secondary btn-sm mt-2">
                {pending ? "Checking…" : "Check"}
              </button>
            </details>
          </div>
        </li>
      </ol>

      {message && <Alert tone={message.kind === "ok" ? "success" : "error"}>{message.text}</Alert>}

      {current?.problem && <Alert tone="error">{current.problem}</Alert>}

      {current && !current.problem && (
        <div className="border-t border-dashed border-line pt-4">
          <p className="font-bold">
            {source ?? "Pasted cells"} · checked {current.rows.length} row{current.rows.length === 1 ? "" : "s"}
          </p>
          {party && (
            <p className="mt-1">
              {current.counts.new} {noun[current.counts.new === 1 ? 0 : 1]} ready.
              {bad.length > 0 && ` ${bad.length} row${bad.length === 1 ? " needs" : "s need"} fixing.`}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="badge badge-yes text-sm">{current.counts.new} new</span>
            <span className="badge badge-no text-sm">{current.counts.exists} already on the list</span>
            {current.counts.error > 0 && (
              <span className="badge badge-bride text-sm">
                {current.counts.error} problem{current.counts.error === 1 ? "" : "s"}
              </span>
            )}
          </div>
          {bad.length > 0 && party && (
            <>
              <ul className="mt-3 max-h-96 space-y-3 overflow-y-auto">
                {bad.map((r) => (
                  <li key={r.line} className="card p-3">
                    <p className="text-sm font-bold text-danger-ink">
                      Row {r.line}: {r.errors.join(" ")}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {box(r, "name", party.one ? "Guest" : "Family")}
                      <label className="block min-w-0">
                        <span className="label">Group</span>
                        <select className="input" value={edits[r.line]?.group ?? r.cells?.group ?? ""} onChange={(e) => edit(r.line, "group", e.target.value)}>
                          <option value="">None</option>
                          {party.groups.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                          {r.unknownGroup && <option value={r.cells?.group}>{r.unknownGroup} (new)</option>}
                          {!r.unknownGroup && r.cells?.group && !party.groups.includes(r.cells.group) && <option value={r.cells.group}>{r.cells.group}</option>}
                        </select>
                      </label>
                      {box(r, "mobile", "Mobile")}
                      {!party.one && box(r, "cap", "Guest count")}
                    </div>
                    {r.unknownGroup &&
                      (party.isOwner ? (
                        <button type="button" className="btn btn-secondary btn-sm mt-2" disabled={pending} onClick={() => onAddGroup(r.unknownGroup!)}>
                          Add {r.unknownGroup} as a group
                        </button>
                      ) : (
                        <p className="hint mt-2">Only the owner can add a group.</p>
                      ))}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" disabled={pending || Object.keys(edits).length === 0} onClick={() => recheck(editRows(text, edits))}>
                  Check the changes
                </button>
                <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => recheck(dropRows(text, bad.map((r) => r.line)))}>
                  Leave {bad.length === 1 ? "that 1" : `those ${bad.length}`} out
                </button>
              </div>
            </>
          )}
          {problems.length > 0 && (
            <ul className="mt-3 max-h-80 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
              {problems.flatMap((r) => [
                ...r.errors.map((e) => (
                  <li key={`${r.line}e${e}`} className="text-kumkum-dark">
                    Row {r.line}: {e}
                  </li>
                )),
                ...r.warnings.map((w) => (
                  <li key={`${r.line}w${w}`} className="text-ink-soft">
                    Row {r.line}: {w}
                  </li>
                )),
              ])}
            </ul>
          )}
          {!party && current.counts.error > 0 && <p className="hint mt-2">Fix those rows in your sheet, then choose the file or paste the rows again.</p>}
        </div>
      )}

      <button type="button" onClick={onSave} disabled={pending || !canSave} className="btn btn-primary min-h-[52px] w-full text-base sm:w-auto">
        <Check className="h-5 w-5" aria-hidden="true" />
        {current && current.counts.error > 0
          ? `Fix ${current.counts.error} row${current.counts.error === 1 ? "" : "s"} to add ${noun[1]}`
          : current && current.counts.new > 0
            ? `Add ${current.counts.new} ${noun[current.counts.new === 1 ? 0 : 1]}`
            : `Add ${noun[1]}`}
      </button>
    </div>
  );
}
