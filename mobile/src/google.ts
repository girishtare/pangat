import { App as Phone } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { googleSession, web } from "./api";

// Google sign-in, in the phone's browser (src/lib/appGoogle.ts says how it goes).

const KEY = "google";
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const DIDNT = "Google sign-in didn’t finish. Please try again, or use your email.";

/** Kept on the phone because Android may close the app while the browser is open. */
function takeSecret(): string | null {
  const [secret, at] = (localStorage.getItem(KEY) ?? "").split(" ");
  localStorage.removeItem(KEY);
  return secret && Date.now() - Number(at) < 15 * 60_000 ? secret : null;
}

export async function startGoogle(): Promise<string | null> {
  try {
    const secret = base64(crypto.getRandomValues(new Uint8Array(32)));
    const hash = base64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
    localStorage.setItem(KEY, `${secret} ${Date.now()}`);
    await Browser.open({ url: web(`/api/app/google?c=${hash}`) });
    return null;
  } catch {
    return "The phone’s browser didn’t open. Use your email instead.";
  }
}

/** Calls back when the browser hands over. Links nobody here asked for are ignored. */
export function onGoogleBack(busy: () => void, done: (problem: string | null) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const on = Phone.addListener("appUrlOpen", async ({ url }) => {
    const secret = takeSecret();
    if (!secret) return;
    Browser.close().catch(() => {});
    const code = URL.canParse(url) ? new URL(url).searchParams.get("code") : null;
    if (!code) return done(DIDNT);
    busy();
    done(await googleSession(code, secret));
  });
  return () => void on.then((l) => l.remove());
}
