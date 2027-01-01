import type { NextRequest } from "next/server";
import app from "../../../../../mobile/app.config.json";
import { backToApp, isGoogleCode } from "@/lib/appGoogle";

/** Google sign-in from the app ends here, in the phone's browser: open the app again. The button is for browsers that won't do it unasked. */
export function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const link = backToApp(app.id, isGoogleCode(code) ? code : null);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><title>Back to the app</title>
<style>body{margin:0;min-height:100svh;display:grid;place-content:center;gap:24px;padding:24px;box-sizing:border-box;text-align:center;font:400 16px/24px Roboto,system-ui,sans-serif;background:#f8faf8;color:#191c1a}a{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;border-radius:24px;background:#005230;color:#fff;font-weight:500;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#101412;color:#e1e3df}a{background:#8fd6ad;color:#00391f}}</style></head>
<body><p>Going back to the app.</p><a href="${link}">Open the app</a><script>location.replace(${JSON.stringify(link)})</script></body></html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
    },
  });
}
