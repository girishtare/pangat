import { answer, appClient, fields, refuse, SIGN_IN_AGAIN, TRY_AGAIN } from "@/lib/appRoute";
import { toAppSession } from "@/lib/appSession";

export { OPTIONS } from "@/lib/appRoute";

/** A new token for an old one. 401 only when Supabase says no, so a bad connection never signs anyone out. */
export async function POST(req: Request) {
  const { refresh } = await fields(req, "refresh");
  if (!refresh) return refuse(SIGN_IN_AGAIN, 401);
  const client = appClient();
  if (!client) return refuse(TRY_AGAIN, 503);
  const { data, error } = await client.auth.refreshSession({ refresh_token: refresh });
  if (data.session) return answer({ ok: true, session: toAppSession(data.session) });
  if (error?.status && error.status >= 400 && error.status < 500 && error.status !== 429) return refuse(SIGN_IN_AGAIN, 401);
  console.error("app session not refreshed", error?.status, error?.code);
  return refuse(TRY_AGAIN, 503);
}
