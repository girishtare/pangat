"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { householdCardLinks, type CardLinks } from "./cardActions";

/**
 * "Download patrika": saves the household's invitation card with their name
 * (owner, 5 Dec), as made ahead on Event settings. A Both household has two
 * cards: Marathi and English, each saved as its own PDF. `compact` is the small
 * icon on the Guest list.
 */
export default function CardDownload({ slug, id, name, compact = false }: { slug: string; id: string; name: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<CardLinks | null>(null);

  const save = (url: string) => {
    // The link is made to save the file (Content-Disposition), so the page stays put.
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
  };

  const go = async () => {
    setBusy(true);
    const r = await householdCardLinks(slug, id).catch(() => ({ ok: false as const, message: "Couldn't fetch the card. Try again." }));
    setBusy(false);
    setLinks(r);
    if (r.ok && r.cards.length === 1) save(r.cards[0].url);
  };

  const label = `Download patrika for ${name}`;
  return (
    <span className={`relative inline-flex ${compact ? "" : "flex-col"}`}>
      <button
        type="button"
        onClick={() => void go()}
        disabled={busy}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className={compact ? "inline-flex h-8 w-8 items-center justify-center rounded-lg text-kumkum hover:bg-kumkum-soft" : "btn btn-secondary"}
      >
        {busy ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
        ) : (
          <Download className={compact ? "h-[18px] w-[18px]" : "h-5 w-5"} aria-hidden="true" />
        )}
        {!compact && "Download patrika"}
      </button>
      {links && (links.ok ? links.cards.length > 1 : true) && (
        <span
          role="status"
          className={`${compact ? "absolute left-0 top-full z-20 mt-1 w-64" : "mt-2 max-w-xs"} rounded-xl border border-line bg-card p-2 text-sm shadow-[0_8px_24px_rgba(60,30,20,0.12)]`}
        >
          {links.ok ? (
            <span className="flex flex-wrap gap-1.5">
              {links.cards.map((c) => (
                <button key={c.lang} type="button" className="btn btn-secondary btn-sm" onClick={() => save(c.url)}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {c.lang === "mr" ? "Marathi" : "English"}
                </button>
              ))}
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLinks(null)}>
                Close
              </button>
            </span>
          ) : (
            <span className="flex items-start gap-2 text-kumkum">
              {links.message}
              <button type="button" className="shrink-0 text-ink-soft underline" onClick={() => setLinks(null)}>
                OK
              </button>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
