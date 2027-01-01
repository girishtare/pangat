import "server-only";
import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";

/**
 * Supabase client acting as the signed-in host, from their session cookies.
 * Uses the publishable key, so row-level security decides what they can read.
 * Returns null when host sign-in is not configured.
 */
export async function hostClient(): Promise<SupabaseClient | null> {
  const cfg = supabaseConfig();
  if (!cfg?.publishableKey) return null;
  const store = await cookies();
  return createServerClient(cfg.url, cfg.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. src/proxy.ts refreshes
          // the session on every /host request, so this is safe to ignore.
        }
      },
    },
  });
}

/**
 * For emailed codes only. Supabase counts code requests by IP address, and
 * ours all come from this server, so everyone would share one allowance. With
 * a secret key it accepts the visitor's own address in sb-forwarded-for
 * ("IP address forwarding", docs/auth-setup.md). Same cookies, so checking a
 * code signs the person in. Never read data with this client.
 *
 * `use` "send" writes no cookies: an action that sets one makes the browser
 * refresh the page, and after a new release that is a full reload, which threw
 * people off the code screen. A typed code needs nothing from the sending.
 * "app" writes none either: the Android app keeps its own session.
 */
export async function codeClient(use: "send" | "check" | "app"): Promise<SupabaseClient | null> {
  const cfg = supabaseConfig();
  if (!cfg?.publishableKey) return null;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  const own = ip && cfg.serviceRoleKey.startsWith("sb_secret_") ? ip : null;
  const store = await cookies();
  return createServerClient(cfg.url, own ? cfg.serviceRoleKey : cfg.publishableKey, {
    ...(own && { global: { headers: { "sb-forwarded-for": own } } }),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        if (use === "check") for (const { name, value, options } of list) store.set(name, value, options);
      },
    },
  });
}
