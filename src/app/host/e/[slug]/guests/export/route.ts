import { hostGate } from "@/lib/host";
import { hasFriends } from "@/lib/friends";
import { SECOND_LANGUAGES } from "@/lib/languages";
import { buildGuestExport, type ExportHousehold } from "@/lib/exportGuests";

export const dynamic = "force-dynamic";

/**
 * The guest list as an Excel file (owner, 14 Nov). Read with the host's own
 * session, so row-level security keeps a co-owner to their side.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await hostGate(slug);
  if (!gate.ok) {
    return new Response("Sign in as a host of this event to download the guest list.", {
      status: gate.reason === "signed_out" ? 401 : 403,
    });
  }
  const { host } = gate;
  const { data, error } = await host.client
    .from("households")
    .select(
      "side, group_id, name_en, name_mr, mobile, location, soft_cap, notes, emails, short_code, slip_lang, invite_by_card, invite_by_wa, card_sent_at, wa_sent_at, invites(function_id), responses(function_id, status, heads, veg)",
    )
    .eq("event_id", host.event.id)
    .range(0, 9999);
  if (error) return new Response("Couldn't read the guest list. Please try again.", { status: 500 });

  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const households: ExportHousehold[] = ((data ?? []) as any[]).map((r) => ({
    side: r.side,
    groupId: r.group_id ?? null,
    nameEn: r.name_en,
    nameMr: r.name_mr,
    mobile: r.mobile,
    location: r.location ?? null,
    softCap: r.soft_cap,
    notes: r.notes ?? null,
    emails: r.emails ?? [],
    shortCode: r.short_code,
    slipLang: r.slip_lang === "en" || r.slip_lang === "mr" ? r.slip_lang : "both",
    invite: { card: r.invite_by_card !== false, wa: !!r.invite_by_wa, cardSent: !!r.card_sent_at, waSent: !!r.wa_sent_at },
    functionIds: (r.invites ?? []).map((i: { function_id: string }) => i.function_id),
    replies: (r.responses ?? []).map((x: { function_id: string; status: string; heads: number; veg: number }) => ({
      functionId: x.function_id,
      status: x.status,
      heads: Number(x.heads) || 0,
      veg: Number(x.veg) || 0,
    })),
  }));

  const file = await buildGuestExport({
    eventName: host.event.name,
    functions: host.functions.map((f) => ({ id: f.id, name: f.name, catered: f.catered, vegOnly: f.vegOnly })),
    households,
    emails: hasFriends(host.event.kind),
    onePerson: host.event.inviteFor === "person",
    englishOnly: !host.event.secondLang,
    secondName: SECOND_LANGUAGES[host.event.secondLang ?? "mr"].name,
    groups: host.event.kind === "wedding" ? null : host.event.groups.map((g) => ({ id: g.id, name: g.name.en })),
  });
  // Date in India, e.g. 2026-11-14.
  const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const side = host.side ? `-${host.side}` : "";
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pangat-guest-list-${slug}${side}-${day}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
