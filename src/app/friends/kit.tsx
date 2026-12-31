import type { ReactNode } from "react";

// The friends' pages: 17 px text, big buttons, one column. Design: 31 Dec.
export const H1 = "wrap-names font-display text-[1.875rem] leading-tight text-ink";
export const H2 = "font-display text-[1.3125rem] leading-snug text-ink";
export const box = "rounded-[1.25rem] border border-line bg-card px-4 py-[18px]";
export const small = "text-[0.9375rem] text-ink-soft";
const base = "flex min-h-[3.25rem] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border-2 px-4 py-2 text-center text-[1.0625rem] font-semibold leading-tight disabled:cursor-not-allowed disabled:opacity-55";
export const primary = `${base} border-kumkum bg-kumkum text-white hover:bg-kumkum-dark`;
export const outline = `${base} border-kumkum bg-card text-kumkum hover:bg-kumkum-soft`;
export const danger = `${base} border-danger bg-danger text-white hover:bg-danger-ink`;
export const quiet = "inline-flex min-h-11 cursor-pointer items-center self-start font-semibold text-kumkum underline underline-offset-[3px]";
export const field = "input min-h-[3.25rem] !text-[1.0625rem]";
export const fieldLabel = "mb-1.5 block font-semibold";

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="font-semibold text-danger">
      {children}
    </p>
  );
}
