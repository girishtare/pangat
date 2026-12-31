"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FolderDown } from "lucide-react";
import { makeZip, uniqueNames } from "@/lib/zip";
import { chooseFolder, folderSupported, saveInFolder } from "../../../../ui/saveFolder";
import { namedCardsForZip } from "./actions";
import { SIDE_NAME } from "@/lib/sides";

type Side = "all" | "bride" | "groom";
type Lang = "all" | "mr" | "en";

/**
 * Download every guest's patrika with their name as one ZIP (owner, 5 Dec).
 * The browser fetches the stored cards and zips them: the server can't send
 * ~60 MB in one go. Only cards that are made and up to date are included.
 */
export default function CardsZip({ slug }: { slug: string }) {
  const [side, setSide] = useState<Side>("all");
  const [lang, setLang] = useState<Lang>("all");
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef(false);
  const [canFolder, setCanFolder] = useState(false);
  useEffect(() => setCanFolder(folderSupported()), []);

  const run = async (toFolder: boolean) => {
    setNote(null);
    // Straight from the tap: the folder picker opens only then (owner, 5 Dec: save where I choose).
    const dir = toFolder ? await chooseFolder() : null;
    if (toFolder && !dir) return;
    const list = await namedCardsForZip(slug).catch(() => null);
    if (!list || !list.ok) return setNote(list && !list.ok ? list.message : "Couldn't list the cards. Try again.");
    const cards = list.cards.filter((c) => (side === "all" || c.side === side) && (lang === "all" || c.lang === lang));
    if (!cards.length) return setNote("No cards made for that choice yet. Make them above first.");
    stop.current = false;
    const names = uniqueNames(cards.map((c) => c.fileName));
    const files: { name: string; data: Uint8Array }[] = [];
    let failed = 0;
    setProgress({ done: 0, of: cards.length });
    // A few at a time: quicker than one by one, gentle on the connection.
    for (let i = 0; i < cards.length && !stop.current; i += 6) {
      await Promise.all(
        cards.slice(i, i + 6).map(async (c, k) => {
          try {
            const res = await fetch(c.url);
            if (!res.ok) throw new Error(String(res.status));
            if (dir) {
              // Into the folder as it arrives: nothing held in memory.
              await saveInFolder(dir, names[i + k], await res.blob());
              files[i + k] = { name: names[i + k], data: new Uint8Array(0) };
            } else files[i + k] = { name: names[i + k], data: new Uint8Array(await res.arrayBuffer()) };
          } catch (e) {
            console.warn(`card for ${c.name} not downloaded`, e);
            failed++;
          }
        }),
      );
      setProgress({ done: Math.min(i + 6, cards.length), of: cards.length });
    }
    setProgress(null);
    if (stop.current) return setNote("Stopped. Nothing was saved.");
    const got = files.filter(Boolean);
    if (!got.length) return setNote("No card could be downloaded. Check your connection and try again.");
    if (dir) {
      return setNote(`Saved ${got.length} card${got.length === 1 ? "" : "s"} in “${dir.name}”.${failed ? ` ${failed} couldn't be downloaded; run it again for those (saved ones are replaced, not doubled).` : ""}`);
    }
    const zip = makeZip(got);
    const what = [side === "all" ? "" : SIDE_NAME[side], lang === "all" ? "" : lang === "mr" ? "Marathi" : "English"]
      .filter(Boolean)
      .join(", ");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
    a.download = `Patrika with names${what ? ` - ${what}` : ""}.zip`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    setNote(
      `Saved ${got.length} card${got.length === 1 ? "" : "s"} (${Math.round(zip.length / 1048576)} MB).${failed ? ` ${failed} couldn't be downloaded; try again for those.` : ""}`,
    );
  };

  return (
    <div className="mt-4 border-t border-line pt-4">
      <h4 className="font-bold">Download all</h4>
      <p className="mt-1 text-[0.8125rem] text-ink-soft">
        Every card that is made, one PDF per household and language, named like &ldquo;Invitation card - Aarti Tare (Marathi).pdf&rdquo;. Cards still to
        make are left out. &ldquo;Save all in a folder&rdquo; asks for the folder and puts the PDFs straight in it (Chrome or Edge on a computer); the ZIP
        goes to Downloads.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-semibold">Side</span>
          <select className="input" value={side} onChange={(e) => setSide(e.target.value as Side)} disabled={!!progress}>
            <option value="all">Both sides</option>
            <option value="bride">{SIDE_NAME.bride}</option>
            <option value="groom">{SIDE_NAME.groom}</option>
          </select>
        </label>
        <label data-mr className="text-sm">
          <span className="mb-1 block font-semibold">Language</span>
          <select className="input" value={lang} onChange={(e) => setLang(e.target.value as Lang)} disabled={!!progress}>
            <option value="all">Marathi and English</option>
            <option value="mr">Marathi</option>
            <option value="en">English</option>
          </select>
        </label>
        {progress ? (
          <button type="button" className="btn btn-secondary" onClick={() => (stop.current = true)}>
            Stop
          </button>
        ) : (
          <>
            {canFolder && (
              <button type="button" className="btn btn-primary" onClick={() => void run(true)}>
                <FolderDown className="h-5 w-5" aria-hidden="true" />
                Save all in a folder
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => void run(false)}>
              <Download className="h-5 w-5" aria-hidden="true" />
              Download ZIP
            </button>
          </>
        )}
      </div>
      {progress && (
        <p className="mt-2 text-[0.8125rem] text-ink-soft" aria-live="polite">
          Downloading {progress.done} of {progress.of}…
        </p>
      )}
      {note && (
        <p className="mt-2 text-[0.8125rem]" aria-live="polite">
          {note}
        </p>
      )}
    </div>
  );
}
