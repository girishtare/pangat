import { z } from "zod";
import { canEdit } from "@/lib/appEvent";
import { answer, asUser, refuse } from "@/lib/appRoute";
import { friendBook, hostBook, own, refused, startBill } from "@/lib/costChanges";
import { costsFor, friendOf } from "@/lib/guest";
import { hostOf, type SignedIn } from "@/lib/host";
import { billSignedUrl, billTable } from "@/lib/store/expenses";

export { OPTIONS } from "@/lib/appRoute";

const asked = z.object({ id: z.uuid(), upload: z.object({ size: z.int(), type: z.string().max(100) }).optional() });
type Who = Extract<SignedIn, { ok: true }>;

/** A link to an expense's bill that works for an hour; with `upload`, a one-time link to send a new one to (then `bill` on /change records it). */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const parsed = asked.safeParse(await req.json().catch(() => null));
  return asUser(req, async (who) => {
    if (!parsed.success) return refuse("That bill can’t be opened.");
    const { id, upload } = parsed.data;
    if (!upload) {
      const path = await billOf(who, slug, id);
      return path ? answer({ ok: true, url: await billSignedUrl(path) }) : answer({ ok: false, error: "There’s no bill here any more." });
    }
    const r = await target(who, slug, id, upload);
    return answer(typeof r === "string" ? { ok: false, error: r } : { ok: true, ...r });
  });
}

/** As on the website's own bill pages: the owner, read as themselves, or a friend once the costs are split. */
async function billOf(who: Who, slug: string, id: string): Promise<string | null> {
  const gate = await hostOf(who, slug);
  if (gate.ok) {
    const { host } = gate;
    if (!host.canManage) return null;
    const { data } = await host.client.from(billTable(host.event.kind)).select("bill_path").eq("event_id", host.event.id).eq("id", id).maybeSingle();
    return data?.bill_path ?? null;
  }
  const friend = await friendOf(who, slug);
  if (!friend?.event.access.costs) return null;
  const { book } = await costsFor(friend);
  return book.splitting ? (book.expenses.find((e) => e.id === id)?.billPath ?? null) : null;
}

async function target(who: Who, slug: string, id: string, file: { size: number; type: string }): Promise<{ url: string; path: string } | string> {
  const gone = "That expense isn’t there any more.";
  const gate = await hostOf(who, slug);
  if (gate.ok) {
    if (!canEdit(gate.host.event.kind)) return "Weddings are changed on the website for now.";
    const b = await hostBook(gate.host);
    if (typeof b === "string") return b;
    return b.book.expenses.some((e) => e.id === id) ? startBill(gate.host.event.id, id, file.size, file.type) : gone;
  }
  const friend = await friendOf(who, slug);
  const b = friend && (await friendBook(friend, who.userId));
  if (!b || typeof b === "string") return b ?? gone;
  const e = own(b, id);
  return refused(e) ? (typeof e === "string" ? e : gone) : startBill(b.eventId, e.id, file.size, file.type);
}
