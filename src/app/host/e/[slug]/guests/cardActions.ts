"use server";

import { hostGate } from "@/lib/host";
import { loadHousehold, namedCardDownloads } from "@/lib/store/admin";

export type CardLinks =
  | { ok: true; expected: ("Marathi" | "English")[]; cards: { lang: "mr" | "en"; fileName: string; url: string }[] }
  | { ok: false; message: string };

/**
 * One household's patrika with their name, as made ahead on Event settings
 * (owner, 5 Dec): links that save the PDF, for any host of that household's side.
 */
export async function householdCardLinks(slug: string, householdId: string): Promise<CardLinks> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, message: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  if (typeof householdId !== "string" || !/^[0-9a-f-]{36}$/i.test(householdId)) return { ok: false, message: "Unknown household." };
  const hh = await loadHousehold(gate.host.event.id, householdId);
  if (!hh || (gate.host.side && gate.host.side !== hh.side)) return { ok: false, message: "That household isn't on your list." };
  const cards = await namedCardDownloads(gate.host.event.id, { householdId, download: true });
  if (!cards.length) {
    return {
      ok: false,
      message: "Their card isn't made yet. The owner makes it on Event settings → Invitation card → Guests' cards with their name.",
    };
  }
  return { ok: true, expected: gate.host.event.secondLang ? ["Marathi", "English"] : ["English"], cards: cards.map(({ lang, fileName, url }) => ({ lang, fileName, url })) };
}
