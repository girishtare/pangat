import { NextResponse, type NextRequest } from "next/server";
import { householdByLinkCode, namedCardDownloads } from "@/lib/store/admin";
import { isLinkCode } from "@/lib/outreach";

export const dynamic = "force-dynamic";

/**
 * A short card link (/i/<code>/mr or /en, the {card_mr} / {card_en} lines in
 * WhatsApp messages). When the household's card with their name is made
 * (Event settings → Invitation card), the link downloads that PDF straight
 * away (owner, 5 Dec): a fresh one-hour link on every tap, so the message's link
 * never expires. Otherwise it goes on to the card page, which makes the card
 * on the guest's phone.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string; lang: string }> }) {
  const { code, lang } = await params;
  const hh = isLinkCode(code) && (lang === "mr" || lang === "en") ? await householdByLinkCode(code) : null;
  if (!hh) return NextResponse.redirect(new URL(`/r/${encodeURIComponent(code)}`, req.url), 302);
  const made = await namedCardDownloads(hh.eventId, { householdId: hh.id, download: true }).catch((e) => {
    console.error("stored card lookup failed", e);
    return [];
  });
  const card = made.find((c) => c.lang === lang);
  if (card) {
    const res = NextResponse.redirect(card.url, 302);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  return NextResponse.redirect(new URL(`/r/${hh.token}/card?l=${lang}`, req.url), 302);
}
