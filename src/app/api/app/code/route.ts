import { sendCode } from "@/app/friends/actions";
import { answer, fields } from "@/lib/appRoute";

export { OPTIONS } from "@/lib/appRoute";

/** Emails a code, as the website's sign-in page does: the same answer whether or not the address is known. */
export async function POST(req: Request) {
  return answer(await sendCode(null, (await fields(req, "email")).email));
}
