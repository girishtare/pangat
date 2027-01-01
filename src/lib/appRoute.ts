import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { SignedIn } from "./host";
import { supabaseConfig } from "./supabase/config";

// The Android app's side door (mobile/, docs/features/android-app). It signs in
// with a token it keeps itself, never with a cookie, so none of this touches a
// browser's sign-in on the website.

/** The address the app's own screens run at, on every phone. Needed for the browser engine to let it read the answers. */
const ORIGIN = "https://localhost";

const headers = {
  "access-control-allow-origin": ORIGIN,
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-max-age": "86400",
  "cache-control": "private, no-store",
  vary: "origin",
};

export const answer = (body: object, status = 200) => Response.json(body, { status, headers });
export const refuse = (error: string, status = 400) => answer({ ok: false, error }, status);
export const OPTIONS = () => new Response(null, { status: 204, headers });
export const SIGN_IN_AGAIN = "Please sign in again.";
export const TRY_AGAIN = "That didn’t work. Please try again in a few minutes.";

export const bearer = (req: Request): string | null => /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

/** A Supabase client that acts as whoever holds `token` (row-level security applies), or as nobody. */
export function appClient(token?: string) {
  const cfg = supabaseConfig();
  if (!cfg?.publishableKey) return null;
  return createClient(cfg.url, cfg.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(token && { global: { headers: { Authorization: `Bearer ${token}` } } }),
  });
}

/** Who is asking. Supabase is asked each time, so a signed-out or deleted login stops working at once. */
async function appUser(req: Request): Promise<Extract<SignedIn, { ok: true }> | null> {
  const token = bearer(req);
  const client = token && appClient(token);
  if (!client) return null;
  const { data, error } = await client.auth.getUser(token);
  // Supabase being down isn't the same as being signed out: the app would forget its session.
  if (error && (!error.status || error.status >= 500 || error.status === 429)) throw error;
  return data.user ? { ok: true, client, userId: data.user.id, email: data.user.email || "you" } : null;
}

/** Runs `work` for a signed-in caller; 401 when they aren't. */
export async function asUser(req: Request, work: (who: Extract<SignedIn, { ok: true }>) => Promise<Response>): Promise<Response> {
  try {
    const who = await appUser(req);
    return who ? await work(who) : refuse(SIGN_IN_AGAIN, 401);
  } catch (err) {
    console.error("app request failed", err);
    return refuse(TRY_AGAIN, 503);
  }
}

/** The text fields of a JSON body; "" for anything missing or odd. */
export async function fields<K extends string>(req: Request, ...names: K[]): Promise<Record<K, string>> {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  return Object.fromEntries(names.map((n) => [n, typeof body?.[n] === "string" ? (body[n] as string).slice(0, 2000) : ""])) as Record<K, string>;
}
