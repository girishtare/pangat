import { appEvent } from "@/lib/appEvent";
import { answer, asUser, refuse } from "@/lib/appRoute";

export { OPTIONS } from "@/lib/appRoute";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return asUser(req, async (who) => {
    const event = await appEvent(who, slug);
    return event ? answer({ ok: true, event }) : refuse("You can’t see this event any more.", 404);
  });
}
