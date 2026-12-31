import { NextResponse, type NextRequest } from "next/server";
import { costsFor, friendGate } from "@/lib/guest";
import { billSignedUrl } from "@/lib/store/expenses";

export const dynamic = "force-dynamic";

/** Someone sharing the costs opens a bill: /e/<slug>/costs/bill?id=<expense>. A signed link for an hour. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = NextResponse.redirect(new URL(`/e/${slug}/costs`, request.nextUrl.origin));
  const gate = await friendGate(slug);
  if (!gate.ok || !gate.friend.event.access.costs) return back;
  const { book } = await costsFor(gate.friend);
  const path = book.splitting ? book.expenses.find((e) => e.id === request.nextUrl.searchParams.get("id"))?.billPath : null;
  return path ? NextResponse.redirect(await billSignedUrl(path)) : back;
}
