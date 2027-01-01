// Google sign-in for the Android app. Google refuses to run inside an app's own
// browser engine, so the app opens the phone's browser:
//   the app makes a secret and opens /api/app/google?c=<its hash>
//   → Google → Supabase → /api/app/back?code=… → back into the app with the code
//   → the app posts the code and the secret to /api/app/google for its session.
// A code is worth nothing without the secret, which never leaves the app until then.

export const isHash = (v: unknown): v is string => typeof v === "string" && /^[\w-]{43}$/.test(v);
export const isSecret = (v: unknown): v is string => typeof v === "string" && /^[\w-]{43,128}$/.test(v);
export const isGoogleCode = (v: unknown): v is string => typeof v === "string" && /^[\w-]{8,200}$/.test(v);

export function googleStart(supabase: string, site: string, hash: string): string {
  const url = new URL("/auth/v1/authorize", supabase);
  url.search = new URLSearchParams({
    provider: "google",
    redirect_to: `${site}/api/app/back`,
    code_challenge: hash,
    code_challenge_method: "s256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Opens the app. It names the app as the only one that may receive it, so another app can't catch the code. */
export const backToApp = (appId: string, code: string | null) =>
  `intent://signed-in?${code ? `code=${code}` : "error=1"}#Intent;scheme=${appId};package=${appId};end`;
