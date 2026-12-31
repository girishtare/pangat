import { isDemo } from "@/lib/store";
import { publicBaseUrl } from "@/lib/site";
import { sendDueNotices } from "@/lib/store/group";

export const dynamic = "force-dynamic";

/**
 * Asked every ten minutes by the database (migration 0043): sends the emails
 * about people waiting that the one-an-hour rule held back. Open to anyone, as
 * asking does nothing when none is due and says nothing about any event.
 */
export async function GET() {
  if (!isDemo()) {
    try {
      await sendDueNotices(await publicBaseUrl());
    } catch (err) {
      console.error("group notices failed", err);
      return new Response(null, { status: 500 });
    }
  }
  return new Response(null, { status: 204 });
}
