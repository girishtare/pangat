"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { SharedBook } from "@/lib/sharedExpenses";
import { WhatsAppIcon } from "../../../../../ui/kit";
import type { Result } from "../sharedActions";

/** What every part of the page works from. */
export interface Page {
  slug: string;
  eventName: string;
  book: SharedBook;
  asksVeg: boolean;
  today: string;
}

export const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Runs an action: `error` when it was refused, `done` when it worked. */
export function useRun() {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (action: () => Promise<Result>, done?: (id?: string) => void | Promise<void>) => {
    setError(null);
    start(async () => {
      const r = await action().catch(() => ({ ok: false as const, error: "That didn’t save. Check your connection and try again." }));
      if (r.ok) await done?.(r.id);
      else setError(r.error);
    });
  };
  return { error, setError, busy, run };
}

export function ChatButton({ href, label, name, onOpen }: { href: string; label: string; name?: string; onOpen?: () => void }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={name} onClick={onOpen} className="btn btn-sm border-whatsapp bg-card whitespace-nowrap text-whatsapp hover:bg-leaf-soft">
      <WhatsAppIcon className="h-5 w-5 shrink-0" />
      {label}
    </a>
  );
}

export function Counter({ value, least, most, onChange, less, more, text }: { value: number; text?: string; least: number; most: number; onChange: (n: number) => void; less: string; more: string }) {
  const button = "h-11 w-11 shrink-0 rounded-xl border-2 border-line bg-card text-xl font-semibold leading-none text-kumkum disabled:opacity-40";
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button type="button" className={button} aria-label={less} disabled={value <= least} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className={`text-center font-semibold tabular-nums ${text ? "min-w-[4.875rem] whitespace-nowrap" : "min-w-7"}`}>{text ?? value}</span>
      <button type="button" className={button} aria-label={more} disabled={value >= most} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}

/** A list of rows in a rounded box. */
export function Rows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="shrink-0 divide-y divide-line overflow-clip rounded-[14px] border border-line">
      {children}
    </div>
  );
}

export const tick = "h-[22px] w-[22px] shrink-0 accent-kumkum";

/** A row of choices, one of which is picked. */
export function Choices<T extends string>({ legend, name, options, value, onPick, children }: { legend: string; name: string; options: readonly (readonly [T, string])[]; value: string; onPick: (v: T) => void; children?: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([key, text]) => (
          <label key={key} className="choice choice-check min-h-11">
            <input type="radio" name={name} checked={value === key} onChange={() => onPick(key)} />
            {text}
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
