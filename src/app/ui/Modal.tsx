"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * A pop-up opened by the page's own state (PopupButton is the one with its own
 * button). Render it only while it is open. The body scrolls between a fixed
 * title and footer. Escape and the close button close it; a click on the dimmed
 * page doesn't, because what was typed would be lost.
 */
export default function Modal({ title, onClose, width = "max-w-xl", children }: { title: string; onClose: () => void; width?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        // A drop-down or file picker inside sends its own "cancel" up here.
        if (e.target !== dialog.current) return;
        e.preventDefault();
        onClose();
      }}
      className={`card m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] ${width} flex-col overflow-hidden whitespace-normal p-0 text-left text-[0.9375rem] font-normal text-ink outline-none open:flex`}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-paper-deep py-2 pl-5 pr-2">
        <h2 id={id} className="font-display text-[1.1875rem] leading-tight text-kumkum">
          {title}
        </h2>
        <button type="button" onClick={onClose} className="btn btn-quiet btn-sm w-11" aria-label="Close">
          <X className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** The part of a Modal that scrolls. */
export function ModalBody({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>;
}

/** The buttons, always in view; on phones they share the row. */
export function ModalFooter({ error, children }: { error?: string | null; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-5 py-3 max-sm:[&>.btn]:flex-1">
      {error && (
        <p role="alert" className="w-full text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
