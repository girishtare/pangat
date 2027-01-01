import type { NextRequest } from "next/server";
import { googleStart, isGoogleCode, isHash, isSecret } from "@/lib/appGoogle";
import { answer, fields, refuse } from "@/lib/appRoute";
import { toAppSession } from "@/lib/appSession";
import { NOT_NOW } from "@/lib/codes";
import { publicBaseUrl } from "@/lib/site";
import { supabaseConfig } from "@/lib/supabase/config";

export { OPTIONS } from "@/lib/appRoute";

/** The app opens this in the phone's browser: on to Google. */
export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("c");
  const cfg = supabaseConfig();
  if (!isHash(hash) || !cfg) return new Response("Please start again from the app.", { status: 400, headers: { "cache-control": "no-store" } });
  return new Response(null, { status: 302, headers: { location: googleStart(cfg.url, await publicBaseUrl(), hash), "cache-control": "no-store" } });
}

/** The app's code and secret, for its session. Sets no cookie. */
export async function POST(req: Request) {
  const { code, secret } = await fields(req, "code", "secret");
  const cfg = supabaseConfig();
  if (!cfg?.publishableKey) return refuse(NOT_NOW, 503);
  if (!isGoogleCode(code) || !isSecret(secret)) return answer({ ok: false, error: DIDNT });
  try {
    const res = await fetch(new URL("/auth/v1/token?grant_type=pkce", cfg.url), {
      method: "POST",
      headers: { apikey: cfg.publishableKey, "content-type": "application/json" },
      body: JSON.stringify({ auth_code: code, code_verifier: secret }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const s = await res.json().catch(() => null);
    if (res.ok && s?.access_token && s.refresh_token && s.user) return answer({ ok: true, session: toAppSession(s) });
    console.error("app google sign-in failed", res.status, s?.error_code ?? s?.code);
    return res.status >= 500 || res.status === 429 ? refuse(NOT_NOW, 503) : answer({ ok: false, error: DIDNT });
  } catch (err) {
    console.error("app google sign-in failed", err);
    return refuse(NOT_NOW, 503);
  }
}

const DIDNT = "Google sign-in didn’t finish. Please try again, or use your email.";
