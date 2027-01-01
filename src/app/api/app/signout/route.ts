import { answer, appClient, bearer } from "@/lib/appRoute";

export { OPTIONS } from "@/lib/appRoute";

/** Ends this phone's session only; the website stays signed in. */
export async function POST(req: Request) {
  const token = bearer(req);
  if (token) await appClient()?.auth.admin.signOut(token, "local").catch((err) => console.error("app sign-out failed", err));
  return answer({ ok: true });
}
