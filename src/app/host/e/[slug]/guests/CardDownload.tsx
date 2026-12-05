"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { chooseFolder, downloadFile, folderName, folderSupported, onFolderChange, saveInFolder } from "../../../../ui/saveFolder";
import { householdCardLinks } from "./cardActions";

type Note = { ok: boolean; text: string } | null;

/**
 * "Download patrika": saves the household's invitation cards with their name,
 * Marathi and English (owner, 5 Dec), as made ahead on Event settings. On a
 * computer with Chrome or Edge they go into a folder the host picks on the
 * first download (kept while the tab is open); elsewhere, normal downloads.
 * `compact` is the small icon on the Guest list.
 */
export default function CardDownload({ slug, id, name, compact = false }: { slug: string; id: string; name: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [folder, setFolder] = useState<string | null>(null);
  useEffect(() => {
    setFolder(folderName());
    return onFolderChange(setFolder);
  }, []);

  const go = async (pickAgain = false) => {
    setNote(null);
    // The folder picker opens only straight from a tap, so ask for the folder first.
    const useFolder = folderSupported();
    const dir = useFolder ? await chooseFolder(pickAgain) : null;
    if (useFolder && !dir) return; // picker cancelled
    setBusy(true);
    try {
      const r = await householdCardLinks(slug, id);
      if (!r.ok) return setNote({ ok: false, text: r.message });
      const saved: string[] = [];
      for (const c of r.cards) {
        const res = await fetch(c.url);
        if (!res.ok) throw new Error(`card download ${res.status}`);
        const blob = await res.blob();
        if (dir) await saveInFolder(dir, c.fileName, blob);
        else downloadFile(c.fileName, blob);
        saved.push(c.lang === "mr" ? "Marathi" : "English");
      }
      const missing = (["Marathi", "English"] as const).filter((l) => !saved.includes(l));
      setNote({
        ok: true,
        text:
          `Saved ${saved.join(" and ")}${dir ? ` in “${dir.name}”` : ""}.` +
          (missing.length ? ` The ${missing[0]} card isn't made yet (Event settings → Invitation card).` : ""),
      });
    } catch (e) {
      console.error("patrika download failed", e);
      setNote({ ok: false, text: "Couldn't save the card. Check the connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const label = `Download patrika for ${name}`;
  return (
    <span className={`relative inline-flex ${compact ? "" : "flex-col"}`}>
      <button
        type="button"
        onClick={() => void go()}
        disabled={busy}
        aria-label={compact ? label : undefined}
        title={compact ? `${label}${folder ? ` (saves in “${folder}”)` : ""}` : undefined}
        className={compact ? "inline-flex h-8 w-8 items-center justify-center rounded-lg text-kumkum hover:bg-kumkum-soft" : "btn btn-secondary"}
      >
        {busy ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
        ) : (
          <Download className={compact ? "h-[18px] w-[18px]" : "h-5 w-5"} aria-hidden="true" />
        )}
        {!compact && "Download patrika"}
      </button>
      {note && (
        <span
          role="status"
          className={`${compact ? "absolute left-0 top-full z-20 mt-1 w-72" : "mt-2 max-w-xs"} rounded-xl border border-line bg-card p-2 text-sm shadow-[0_8px_24px_rgba(60,30,20,0.12)]`}
        >
          <span className={note.ok ? "text-ink" : "text-kumkum"}>{note.text}</span>
          <span className="mt-1.5 flex flex-wrap gap-3">
            {note.ok && folderSupported() && (
              <button type="button" className="text-ink-soft underline" onClick={() => void go(true)}>
                Save in another folder
              </button>
            )}
            <button type="button" className="text-ink-soft underline" onClick={() => setNote(null)}>
              OK
            </button>
          </span>
        </span>
      )}
    </span>
  );
}
