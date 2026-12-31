"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Download, ExternalLink, FileText, Share2, X } from "lucide-react";
import type { Lang } from "@/lib/types";
import { makeNamedCard } from "../../ui/namedCard";
import { guestCard } from "./actions";

const TEXT = {
  en: { making: "Preparing…", open: "Open", save: "Save", share: "Share", close: "Close", page: "Invitation card, page" },
  mr: { making: "तयार होत आहे…", open: "उघडा", save: "जतन करा", share: "पाठवा", close: "बंद करा", page: "निमंत्रण पत्रिका, पान" },
  hi: { making: "तैयार हो रहा है…", open: "खोलें", save: "सहेजें", share: "भेजें", close: "बंद करें", page: "निमंत्रण पत्रिका, पृष्ठ" },
} satisfies Record<Lang, Record<string, string>>;

type Made = { href: string; fileName: string; file: File | null; plain: boolean };

/** Whether the tap that started this still lets the page open a tab (about five seconds in Chrome). */
function tapStillCounts(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : true;
}

/** The card ready to open, save and (where the phone can) share. */
function asMade(blob: Blob, fileName: string, fallbackType: string): Made {
  const typed = blob.type ? blob : new Blob([blob], { type: fallbackType });
  const file = new File([typed], fileName, { type: typed.type });
  let shareable = false;
  try {
    shareable = !!navigator.canShare?.({ files: [file] });
  } catch {
    // No sharing here: Open and Save still work.
  }
  return { href: URL.createObjectURL(typed), fileName, file: shareable ? file : null, plain: false };
}

/** Opens the card in a new tab; false when the browser blocked it (the tap was too long ago). */
function openInTab(href: string): boolean {
  try {
    return window.open(href, "_blank") !== null;
  } catch {
    return false;
  }
}

/**
 * One invitation card button on the reply page (owner, 20 Nov: one page, fewer taps).
 * The card is made in the background once the page is idle (their name on it,
 * on their own phone, as on the card page), so the first tap opens it at once.
 * After that the button is a menu: Open, Save, Share (phones that can share files).
 * If the card can't be made with the name, the plain card is used.
 */
export default function CardButton({
  token,
  cardLang,
  uiLang,
  label,
  compact,
  family,
  fontClass,
}: {
  token: string;
  cardLang: "en" | "mr";
  uiLang: Lang;
  label: string;
  compact: boolean;
  family: string;
  fontClass: string;
}) {
  const t = TEXT[uiLang];
  const job = useRef<Promise<Made | null> | null>(null);
  // The card's pages as pictures, when made ahead (owner, 3 Dec): shown on this page, no PDF viewer.
  const pagesJob = useRef<{ promise: Promise<string[] | null>; resolve: (p: string[] | null) => void } | null>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [viewer, setViewer] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [menu, setMenu] = useState(false);
  const [used, setUsed] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const pagesKnown = () => {
    if (!pagesJob.current) {
      let resolve!: (p: string[] | null) => void;
      const promise = new Promise<string[] | null>((r) => (resolve = r));
      pagesJob.current = { promise, resolve };
    }
    return pagesJob.current;
  };

  const make = () => {
    job.current ??= (async (): Promise<Made | null> => {
      const card = await guestCard(token, cardLang);
      const shown = card?.ready?.pages ?? null;
      if (shown) {
        // Load the pictures now, so the card shows at once on the tap.
        for (const u of shown) new Image().src = u;
        setPages(shown);
      }
      pagesKnown().resolve(shown);
      if (!card) return null;
      // Made ahead with their name (owner, 3 Dec): just fetch it (for Save and Share). If that fails, make it here as before.
      if (card.ready) {
        const r = await fetch(card.ready.file).catch(() => null);
        if (r?.ok) return asMade(await r.blob(), card.fileName, card.type);
      }
      const res = await fetch(card.url);
      if (!res.ok) return { href: card.url, fileName: card.fileName, file: null, plain: true };
      const raw = await res.arrayBuffer();
      let blob = new Blob([raw.slice(0)], { type: card.type });
      if (card.layout) {
        try {
          blob = await Promise.race([
            makeNamedCard(raw, card.type, card.lines, card.layout, family, cardLang),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("took longer than 25 seconds")), 25_000)),
          ]);
        } catch (e) {
          console.warn("named card failed; using the plain card", e);
        }
      }
      return asMade(blob, card.fileName, card.type);
    })().catch((e) => {
      console.error("card failed", e);
      pagesKnown().resolve(null);
      return null;
    });
    return job.current;
  };

  // Start once the page has settled, so the tap finds the card ready.
  useEffect(() => {
    let done = false;
    const start = () => {
      if (done) return;
      done = true;
      void make().then((m) => (m ? setMade(m) : setFailed(true)));
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(start, { timeout: 2500 }) : window.setTimeout(start, 1200);
    return () => {
      if (!w.requestIdleCallback) window.clearTimeout(id);
    };
    // Once per card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close the menu on a tap elsewhere or Escape.
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const fallback = `/r/${encodeURIComponent(token)}/card?l=${cardLang}`;

  const tap = async () => {
    // Pictures made ahead: show the card here, at once.
    if (pages) return setViewer(true);
    if (!made && !failed) {
      setWaiting(true);
      void make();
      const shown = await pagesKnown().promise;
      if (shown) {
        setWaiting(false);
        return setViewer(true);
      }
    }
    if (used && made) {
      setMenu((m) => !m);
      return;
    }
    // Card page as before when the card couldn't be fetched here.
    if (failed) {
      window.location.href = fallback;
      return;
    }
    setWaiting(true);
    const m = made ?? (await make());
    setWaiting(false);
    if (!m) {
      window.location.href = fallback;
      return;
    }
    setMade(m);
    setUsed(true);
    // Straight to the card while the tap still counts; otherwise the menu, where Open is one tap.
    if (tapStillCounts() && openInTab(m.href)) setMenu(false);
    else setMenu(true);
  };

  const share = async () => {
    if (!made?.file) return;
    try {
      await navigator.share({ files: [made.file] });
    } catch {
      // Cancelled.
    }
    setMenu(false);
  };

  const size = compact ? "min-h-11 gap-1.5 px-2.5 text-[15px]" : "min-h-12 gap-2 px-4 text-base";
  const icon = compact ? "h-[18px] w-[18px] shrink-0" : "h-5 w-5 shrink-0";
  const item = "flex min-h-12 w-full items-center gap-2.5 px-4 text-left text-base font-bold text-ink-e no-underline hover:bg-cream";
  return (
    <div ref={box} className={`relative ${compact ? "" : "w-full"}`}>
      {/* Loads the card font, which the drawing waits for. */}
      <span aria-hidden="true" className={`${fontClass} invisible absolute`}>
        अ <i>a</i>
      </span>
      <button
        type="button"
        onClick={() => void tap()}
        aria-haspopup={used ? "menu" : undefined}
        aria-expanded={used ? menu : undefined}
        aria-busy={waiting || undefined}
        className={`inline-flex w-full items-center justify-center rounded-xl border-2 border-maroon bg-card-e font-bold text-maroon hover:bg-cream ${size}`}
      >
        {waiting ? (
          <span className={`${compact ? "h-4 w-4" : "h-5 w-5"} shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent`} aria-hidden="true" />
        ) : used ? (
          <ChevronDown className={icon} aria-hidden="true" />
        ) : (
          <FileText className={icon} aria-hidden="true" />
        )}
        {waiting && !compact ? t.making : label}
      </button>
      {viewer && pages && <CardViewer pages={pages} made={made} uiLang={uiLang} onClose={() => setViewer(false)} />}
      {menu && made && (
        <div role="menu" className="absolute left-1/2 z-20 mt-1.5 w-max min-w-[11rem] -translate-x-1/2 overflow-hidden rounded-xl border border-sand bg-white text-left shadow-[0_8px_24px_rgba(25,28,27,0.18)]">
          <a role="menuitem" href={made.href} target="_blank" rel="noopener" className={item} onClick={() => setMenu(false)}>
            <ExternalLink className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
            {t.open}
          </a>
          <a role="menuitem" href={made.href} download={made.fileName} className={`${item} border-t border-sand`} onClick={() => setMenu(false)}>
            <Download className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
            {t.save}
          </a>
          {made.file && (
            <button role="menuitem" type="button" onClick={() => void share()} className={`${item} border-t border-sand`}>
              <Share2 className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
              {t.share}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The invitation card shown on the reply page itself, page by page as pictures
 * (owner, 3 Dec: a PDF opened in a new tab sat blank for 10-15 s on Android).
 * Pinch to zoom as on any page. Save and Share give the PDF with their name.
 * The phone's Back button closes it.
 */
function CardViewer({ pages, made, uiLang, onClose }: { pages: string[]; made: Made | null; uiLang: Lang; onClose: () => void }) {
  const t = TEXT[uiLang];
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Back closes the card instead of leaving the page.
    history.pushState({ pangatCard: true }, "");
    const back = () => onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && history.back();
    window.addEventListener("popstate", back);
    document.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    return () => {
      window.removeEventListener("popstate", back);
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const share = async () => {
    if (!made?.file) return;
    try {
      await navigator.share({ files: [made.file] });
    } catch {
      // Cancelled.
    }
  };

  const bar = "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[15px] font-bold";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t.page.replace(/,.*$/, "")} className="fixed inset-0 z-50 flex flex-col bg-[#191c1b]">
      <div className="flex shrink-0 items-center justify-between gap-2 bg-[#191c1b] px-2 py-1.5">
        <button ref={closeBtn} type="button" onClick={() => history.back()} className={`${bar} text-white`}>
          <X className="h-5 w-5" aria-hidden="true" />
          {t.close}
        </button>
        <div className="flex items-center gap-1.5">
          {made && (
            <a href={made.href} download={made.fileName} className={`${bar} bg-white text-maroon no-underline`}>
              <Download className="h-5 w-5" aria-hidden="true" />
              {t.save}
            </a>
          )}
          {made?.file && (
            <button type="button" onClick={() => void share()} className={`${bar} bg-white text-maroon`}>
              <Share2 className="h-5 w-5" aria-hidden="true" />
              {t.share}
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex max-w-[40rem] flex-col gap-2 p-2">
          {pages.map((src, i) => (
            // Signed Storage links, already loading in the background: a plain img, no image optimiser.
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt={`${t.page} ${i + 1}`} className="block h-auto w-full bg-white" decoding="async" />
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
