import type { HostContext } from "@/lib/host";
import { familyLabel } from "@/lib/sides";
import { loadRepliedHouseholds, type StoredReply } from "@/lib/store/replies";
import type { ResponseSource } from "@/lib/types";
import { shortStamp } from "@/lib/when";
import type { ReplyRow } from "./ClearReplies";

const CHANNEL: Record<ResponseSource, string> = {
  qr: "QR code",
  link: "WhatsApp link",
  code: "Phone-in code",
  on_behalf: "On behalf",
};

/** Every household with a reply, ready for the "Clear a reply" list. */
export async function replyRows(host: HostContext): Promise<ReplyRow[]> {
  const households = await loadRepliedHouseholds(host.client, host.event.id);

  const describe = (fn: (typeof host.functions)[number], r: StoredReply) => {
    if (r.status === "no") return `${fn.name.en}: No`;
    const split = fn.catered && !fn.vegOnly ? ` (${r.nonveg} non-veg, ${r.veg} veg)` : "";
    return `${fn.name.en}: Yes · ${r.heads}${split}`;
  };

  return households.map((h) => {
    const lines = host.functions.flatMap((fn) => {
      const reply = h.replies.find((r) => r.functionId === fn.id);
      return reply ? [describe(fn, reply)] : [];
    });
    const latest = h.replies.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
    return {
      id: h.id,
      nameEn: h.nameEn,
      nameMr: h.nameMr,
      sideLabel: familyLabel(h, host.event.groups) ?? "",
      location: h.location,
      placeMr: h.location ? (host.event.placeNamesMr[h.location] ?? null) : null,
      mobile: h.mobile,
      shortCode: h.shortCode,
      lines,
      last: `${CHANNEL[latest.source]} · ${shortStamp(latest.updatedAt)}`,
    };
  });
}
