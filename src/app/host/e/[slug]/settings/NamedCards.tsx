"use client";

import { useEffect, useRef, useState } from "react";
import { makeNamedCard } from "../../../../ui/namedCard";
import { pdfPagesAsJpeg } from "../../../../ui/pdfPages";
import CardsZip from "./CardsZip";
import {
  cardPagesUploadDone,
  cardPagesUploadStart,
  namedCardsDeleteAll,
  namedCardsToMake,
  namedCardUploadDone,
  namedCardUploadStart,
  type NamedCardsState,
} from "./actions";

async function upload(url: string, blob: Blob): Promise<void> {
  const put = await fetch(url, { method: "PUT", body: blob, headers: { "content-type": blob.type, "x-upsert": "true" } });
  if (!put.ok) throw new Error(`upload ${put.status}`);
}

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
    if (s.todo.length === 0 && s.pagesTodo.length === 0) return;
    stop.current = false;
    setRunning(true);
    setNote(null);
    const files = new Map<string, ArrayBuffer>();
    const source = async (path: string) => {
      if (!files.has(path)) {
        const res = await fetch(s.sources[path].url);
        if (!res.ok) throw new Error(`card download ${res.status}`);
        files.set(path, await res.arrayBuffer());
      }
      return files.get(path)!.slice(0);
    };
    let failed = 0;
    let done = 0;
    try {
      // The plain card's pages as pictures, once per card (the same for every guest).
      for (const path of s.pagesTodo) {
        if (stop.current) break;
        setProgress({ done, of: s.todo.length, name: "the card's pages", failed });
        try {
          const pages = await pdfPagesAsJpeg(await source(path));
          const start = await cardPagesUploadStart(slug, path, pages.length);
          if (!start.ok) throw new Error(start.message);
          await Promise.all(pages.map((p, i) => upload(start.urls[i], p)));
          if (!(await cardPagesUploadDone(slug, path)).ok) throw new Error("not stored");
        } catch (e) {
          console.warn("card pages not made", e);
          failed++;
        }
      }
      for (const t of s.todo) {
        if (stop.current) break;
        setProgress({ done, of: s.todo.length, name: t.name, failed });
        try {
          const src = s.sources[t.source];
          const blob = await makeNamedCard(await source(t.source), src.type, t.lines, t.layout, family, t.lang);
          // A PDF card: its page 1 (the envelope with their name) as a picture too.
          const parts = src.type === "application/pdf" ? [blob, ...(await pdfPagesAsJpeg(await blob.arrayBuffer(), 1))] : [blob];
          const start = await namedCardUploadStart(slug, t.householdId, t.lang, t.fingerprint);
          // "changed": edited since the list was made; it shows as still to make next time.
          if (!start.ok) throw new Error(start.message);
          if (start.urls.length !== parts.length) throw new Error("unexpected upload links");
          await Promise.all(parts.map((p, i) => upload(start.urls[i], p)));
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
            : `Done: ${done} card${done === 1 ? "" : "s"} made${s.pagesTodo.length ? ", with the card's pages" : ""}.`,
      );
      await load();
    }
  };

  // While making: keep the screen on and warn before leaving (the 3 Dec run stopped after 28 cards when the laptop slept).
  useEffect(() => {
    if (!running) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const awake = () => void nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    awake();
    const back = () => document.visibilityState === "visible" && awake();
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("beforeunload", leave);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("beforeunload", leave);
      void lock?.release().catch(() => undefined);
    };
  }, [running]);

  const [deleting, setDeleting] = useState(false);
  const deleteAll = async () => {
    if (!state?.ok) return;
    if (!confirm(`Delete all ${state.ready} made cards? Guests' phones make their own card until you make them again (about 7 seconds a card here).`)) return;
    setDeleting(true);
    setNote(null);
    const r = await namedCardsDeleteAll(slug).catch(() => ({ ok: false, message: "Couldn't delete. Try again." }));
    setNote(r.message);
    await load();
    setDeleting(false);
  };

  const left = state?.ok ? state.total - state.ready : 0;
  const pagesLeft = state?.ok ? state.pagesTodo.length : 0;
  return (
    <div className="rounded-xl border border-line p-4">
      {/* Loads the card font, which the drawing waits for. */}
      <span aria-hidden="true" className={`${fontClass} invisible absolute`}>
        अ <i>a</i>
      </span>
      <h3 className="font-bold">Guests&apos; cards with their name</h3>
      <p className="mt-1 text-[0.8125rem] text-ink-soft">
        Made here once and stored, with each page as a picture, so a guest&apos;s card opens on their reply page at once. Without it, the guest&apos;s phone makes the card
        itself and opens it as a PDF (10-15 seconds on Android). After you change a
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
        {state?.ok && (left > 0 || pagesLeft > 0) && !running && (
          <button type="button" className="btn btn-primary" onClick={() => void run()}>
            {left > 0 ? `Make the ${left} missing card${left === 1 ? "" : "s"}` : "Make the card pages"}
          </button>
        )}
        {state?.ok && state.ready > 0 && !running && (
          <button type="button" className="btn btn-secondary" disabled={deleting} onClick={() => void deleteAll()}>
            {deleting ? "Deleting…" : "Delete all made cards"}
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
            <div className="h-full bg-haldi" style={{ width: `${Math.round((progress.done / Math.max(1, progress.of)) * 100)}%` }} />
          </div>
          <p className="mt-1 text-[0.8125rem] text-ink-soft">
            {progress.done} of {progress.of} · {progress.name}
            {progress.failed > 0 && ` · ${progress.failed} failed`}
          </p>
        </div>
      )}
      {note && <p className="mt-2 text-[0.8125rem]">{note}</p>}
      {state?.ok && state.ready > 0 && <CardsZip slug={slug} />}
    </div>
  );
}
