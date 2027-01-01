import { NOT_NOW, verifyCode } from "@/lib/codes";
import { answer, fields, refuse } from "@/lib/appRoute";
import { toAppSession } from "@/lib/appSession";

export { OPTIONS } from "@/lib/appRoute";

export async function POST(req: Request) {
  const { email, code } = await fields(req, "email", "code");
  try {
    const r = await verifyCode("app", email, code);
    if (!r.ok) return answer(r);
    return r.session ? answer({ ok: true, session: toAppSession(r.session) }) : refuse(NOT_NOW, 503);
  } catch (err) {
    console.error("app sign-in failed", err);
    return refuse(NOT_NOW, 503);
  }
}
