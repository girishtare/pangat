"use client";

import { INVITE_FOR } from "@/lib/inviteFor";
import type { InviteFor } from "@/lib/types";

/** The whole family, or only the person invited: one choice for the whole event. */
export default function ForChoice({ value, onChange }: { value: InviteFor | null; onChange: (v: InviteFor) => void }) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {(["family", "person"] as const).map((v) => (
        <label
          key={v}
          className="flex min-h-[4.5rem] cursor-pointer items-start gap-3 rounded-xl border-2 border-line bg-card p-3.5 has-[:checked]:border-kumkum has-[:checked]:bg-kumkum-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-haldi-deep"
        >
          <input type="radio" name="inviteFor" value={v} checked={value === v} onChange={() => onChange(v)} className="mt-0.5 h-5 w-5 shrink-0 accent-kumkum" />
          <span>
            <span className="block font-bold">{INVITE_FOR[v].title}</span>
            <span className="block text-sm text-ink-soft">{INVITE_FOR[v].text}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
