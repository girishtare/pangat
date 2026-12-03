"use client";

import { useEffect, useRef, useState } from "react";
import { makeNamedCard } from "../../../../ui/namedCard";
import { namedCardsToMake, namedCardUploadDone, namedCardUploadStart, type NamedCardsState } from "./actions";

/**
 * Guests' cards with their name, made ahead (owner, 3 Dec: the card took 5-6 s
 * to open because each guest's phone made it). This browser makes every
 * household's card once and stores it; the guest's button then just opens it.
 * A household changed since (name, place, card or placement) shows as still to
 * make, and its guests' phones make it themselves until it is made again.
 */
export default function NamedCards({ slug, family, fontClass }: { slug: string; family: string; fontClass: string }) {
  const [state, setState] = useState<NamedCardsState | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; of: number; name: string; failed: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef(false);

  const load = async () => setState(await namedCardsToMake(slug).catch(() => ({ ok: false as const, message: "Couldn't check the cards. Reload the page." })));
  useEffect(() => {
    void load();
    // Once on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    // Fresh list and fresh links (they last an hour).
    const s = await namedCardsToMake(slug).catch(() => null);
    if (!s || !s.ok) return setNote(s && !s.ok ? s.message : "Couldn't check the cards. Try again.");
    setState(s);
    if (s.todo.length === 0) return;
    stop.current = false;
    setRunning(true);
    setNote(null);
    const files = new Map<string, ArrayBuffer>();
    let failed = 0;
    let done = 0;
    try {
      for (const t of s.todo) {
        if (stop.current) break;
        setProgress({ done, of: s.todo.length, name: t.name, failed });
        try {
          const src = s.sources[t.source];
          if (!files.has(t.source)) {
            const res = await fetch(src.url);
            if (!res.ok) throw new Error(`card download ${res.status}`);
            files.set(t.source, await res.arrayBuffer());
          }
          const blob = await makeNamedCard(files.get(t.source)!.slice(0), src.type, t.lines, t.layout, family, t.lang);
          const start = await namedCardUploadStart(slug, t.householdId, t.lang, t.fingerprint);
          // "changed": edited since the list was made; it shows as still to make next time.
          if (!start.ok) throw new Error(start.message);
          const put = await fetch(start.url, { method: "PUT", body: blob, headers: { "content-type": blob.type, "x-upsert": "true" } });
          if (!put.ok) throw new Error(`upload ${put.status}`);
          if (!(await namedCardUploadDone(slug, t.householdId, t.lang, t.fingerprint)).ok) throw new Error("not stored");
        } catch (e) {
          console.warn(`card for ${t.name} (${t.lang}) not made`, e);
          failed++;
        }
        done++;
      }
    } finally {
      setRunning(false);
      setProgress(null);
      setNote(
        stop.current
          ? `Stopped after ${done} of ${s.todo.length}. Press the button again to go on.`
          : failed
            ? `Done, but ${failed} card${failed === 1 ? "" : "s"} couldn't be made. Press the button again to retry them.`
            : `Done: ${done} card${done === 1 ? "" : "s"} made.`,
      );
      await load();
    }
  };

  const left = state?.ok ? state.total - state.ready : 0;
  return (
    <div className="rounded-xl border border-line p-4">
      {/* Loads the card font, which the drawing waits for. */}
      <span aria-hidden="true" className={`${fontClass} invisible absolute`}>
        अ <i>a</i>
      </span>
      <h3 className="font-bold">Guests&apos; cards with their name</h3>
      <p className="mt-1 text-[0.8125rem] text-ink-soft">
        Made here once and stored, so a guest&apos;s card opens at once. Without it, the guest&apos;s phone makes the card itself (5-6 seconds). After you change a
        household&apos;s name or place, a card or where the name goes, make the missing ones again. Keep this page open while it works.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3" aria-live="polite">
        {!state ? (
          <span className="text-ink-soft">Checking…</span>
        ) : !state.ok ? (
          <span className="text-kumkum">{state.message}</span>
        ) : state.total === 0 ? (
          <span className="text-ink-soft">Upload a card and save where the name goes first.</span>
        ) : (
          <span>
            <strong>{state.ready}</strong> of {state.total} ready
            {left > 0 && !running && <> · {left} to make</>}
          </span>
        )}
        {state?.ok && left > 0 && !running && (
          <button type="button" className="btn btn-primary" onClick={() => void run()}>
            Make the {left} missing card{left === 1 ? "" : "s"}
          </button>
        )}
        {running && (
          <button type="button" className="btn btn-secondary" onClick={() => (stop.current = true)}>
            Stop
          </button>
        )}
      </div>
      {progress && (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded-full bg-sand-soft">
            <div className="h-full bg-haldi" style={{ width: `${Math.round((progress.done / progress.of) * 100)}%` }} />
          </div>
          <p className="mt-1 text-[0.8125rem] text-ink-soft">
            {progress.done} of {progress.of} · {progress.name}
            {progress.failed > 0 && ` · ${progress.failed} failed`}
          </p>
        </div>
      )}
      {note && <p className="mt-2 text-[0.8125rem]">{note}</p>}
    </div>
  );
}
