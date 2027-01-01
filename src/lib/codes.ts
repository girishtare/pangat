import "server-only";
import type { Session } from "@supabase/supabase-js";
import { z } from "zod";
import { readCode } from "./friends";
import { codeClient } from "./supabase/session";

// Checking an emailed code, for the website and the Android app alike. Not in
// friends/actions.ts: everything exported there can be called from a browser.

export const NOT_NOW = "Sign-in isn’t working right now. Please try again in a few minutes.";
export const emailOf = (v: unknown) => z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(v);

/** "check" signs this browser in; "app" sets no cookie and hands the session over. */
export async function verifyCode(use: "check" | "app", address: string, digits: string): Promise<{ ok: true; session: Session | null } | { ok: false; error: string }> {
  const no = (error: string) => ({ ok: false as const, error });
  const email = emailOf(address);
  const token = readCode(digits);
  if (!email.success) return no("Check the email address.");
  if (!token) return no("Type the whole code from the email.");
  const supabase = await codeClient(use);
  if (!supabase) return no(NOT_NOW);
  const { data, error } = await supabase.auth.verifyOtp({ email: email.data, token, type: "email" });
  if (!error) return { ok: true, session: data.session };
  if (error.code === "over_request_rate_limit") return no("Too many tries just now. Wait a few minutes and try again.");
  if (error.status && error.status >= 500) {
    console.error("code check failed", error.status, error.code);
    return no(NOT_NOW);
  }
  return no("That code isn’t right, or it’s too old. Check it, or send a new one.");
}
