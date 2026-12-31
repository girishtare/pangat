"use server";

import { revalidatePath } from "next/cache";
import readExcelFile from "read-excel-file/node";
import { hasFriends } from "@/lib/friends";
import { checkSheet, pickSheet, rowsToText, type SheetCheck } from "@/lib/guestlist";
import { hostGate, type HostContext } from "@/lib/host";
import { setPlaceNameMr } from "@/lib/store/admin";
import { admitWaitingLater } from "@/lib/store/group";
import { insertHouseholds, loadHouseholdKeys, type NewHousehold } from "@/lib/store/supabase";
import { newShortCode, newToken } from "@/lib/token";

const MAX_TEXT = 500_000;

export type CheckResult = { ok: true; check: SheetCheck } | { ok: false; error: string };
export type SaveResult =
  | { ok: true; added: number; skipped: number; codes: { name: string; shortCode: string }[] }
  | { ok: false; error: string; check?: SheetCheck };

async function signedInHost(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const gate = await hostGate(slug);
  if (gate.ok) return { host: gate.host };
  if (gate.reason === "demo") return { error: "The guest list can't be changed in demo mode." };
  if (gate.reason === "not_host") return { error: "You are not a host of this event." };
  return { error: "Please sign in again." };
}

async function runCheck(host: HostContext, text: string) {
  const keys = await loadHouseholdKeys(host.event.id);
  // Events other than weddings have groups instead of sides.
  const groups = host.event.kind === "wedding" ? null : host.event.groups.map((g) => ({ id: g.id, name: g.name.en }));
  const check = checkSheet({ text, functions: host.functions, hostSide: host.side, existing: keys, groups, emails: hasFriends(host.event.kind) });
  return { check, usedCodes: new Set(keys.map((k) => k.shortCode)) };
}

/** Read the pasted sheet and report what would happen. Writes nothing. */
export async function checkImport(slug: string, text: string): Promise<CheckResult> {
  if (typeof text !== "string" || text.length > MAX_TEXT) return { ok: false, error: "That paste is too large." };
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const { check } = await runCheck(who.host, text);
  return { ok: true, check };
}

/** Check again and, if every row is fine, add the new households. */
export async function saveImport(slug: string, text: string): Promise<SaveResult> {
  if (typeof text !== "string" || text.length > MAX_TEXT) return { ok: false, error: "That paste is too large." };
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const { check, usedCodes } = await runCheck(who.host, text);
  if (check.problem) return { ok: false, error: check.problem, check };
  if (check.counts.error > 0) return { ok: false, error: "Fix the rows marked in red first. Nothing was added.", check };
  if (check.counts.new === 0) return { ok: false, error: "Every household is already in the guest list. Nothing was added.", check };

  const rows: NewHousehold[] = [];
  for (const r of check.rows) {
    if (r.status !== "new" || !r.draft) continue;
    let shortCode = newShortCode();
    while (usedCodes.has(shortCode)) shortCode = newShortCode();
    usedCodes.add(shortCode);
    rows.push({ ...r.draft, token: newToken(), shortCode });
  }

  try {
    await insertHouseholds(who.host.event.id, rows);
  } catch (err) {
    console.error("saveImport failed", err);
    return { ok: false, error: "Saving failed, so nothing was added. Please try again." };
  }
  // Someone may be waiting with an email that came with these.
  if (rows.some((r) => r.emails?.length)) await admitWaitingLater(who.host.event.id);
  revalidatePath("/host", "layout");
  return {
    ok: true,
    added: rows.length,
    skipped: check.counts.exists,
    codes: rows.map((r) => ({ name: r.nameEn, shortCode: r.shortCode })),
  };
}

export type ReadResult = { ok: true; text: string; sheet: string } | { ok: false; error: string };

const MAX_UPLOAD_BYTES = 900_000;

/** Reads an uploaded Excel file into the same text as a paste. Writes nothing. */
export async function readSpreadsheet(slug: string, formData: FormData): Promise<ReadResult> {
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file first." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "That file is too large. Keep it under 900 KB (about 5,000 rows)." };
  const name = file.name.toLowerCase();
  if (name.endsWith(".xls")) return { ok: false, error: 'That is an old Excel file (.xls). In Excel choose File → Save As → "Excel Workbook (.xlsx)", then upload that.' };
  if (!name.endsWith(".xlsx")) return { ok: false, error: "Choose an Excel file (.xlsx) or a CSV file." };

  try {
    const sheets = await readExcelFile(Buffer.from(await file.arrayBuffer()));
    const sheet = pickSheet(sheets as unknown as { sheet: string; data: (string | number | boolean | Date | null)[][] }[]);
    if (!sheet) return { ok: false, error: "That file has no sheets." };
    return { ok: true, text: rowsToText(sheet.data), sheet: sheet.sheet };
  } catch (err) {
    console.error("readSpreadsheet failed", err);
    return { ok: false, error: "Couldn't read that file. Open it in Excel, save it as an Excel Workbook (.xlsx), and try again." };
  }
}

/** Add one household: the import's result, plus a word about the Marathi place when one was saved or held back. */
export type AddState = (SaveResult & { placeNote?: string }) | null;

const oneLine = (v: FormDataEntryValue | null) => String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();

/** Add one late household. Goes through exactly the same checks as an import. */
export async function addHousehold(slug: string, _prev: AddState, formData: FormData): Promise<AddState> {
  const gate = await hostGate(slug);
  const party = gate.ok && gate.host.event.kind !== "wedding";
  const groupName = party ? (gate.host.event.groups.find((g) => g.id === oneLine(formData.get("group")))?.name.en ?? "") : "";
  // Every family is invited to all the days of a trip.
  const functions = gate.ok && gate.host.event.kind === "trip" ? ["all"] : formData.getAll("functions").map(oneLine).filter(Boolean);
  const header = ["Name", "Marathi name", "Side", "Mobile", "Location", "Functions", "Cap", "Comments / Notes", "Language", "Invite by", "Group", "Email"];
  const row = [
    oneLine(formData.get("name")),
    oneLine(formData.get("nameMr")),
    oneLine(formData.get("side")),
    oneLine(formData.get("mobile")),
    oneLine(formData.get("location")),
    functions.length ? functions.join(", ") : "none",
    oneLine(formData.get("cap")),
    oneLine(formData.get("notes")),
    oneLine(formData.get("lang")) || "both",
    // Events without slips invite on WhatsApp, or by hand ("card") when there is no mobile.
    party
      ? oneLine(formData.get("mobile"))
        ? "whatsapp"
        : "card"
      : formData.getAll("inviteBy").map(String).filter((v) => v === "card" || v === "whatsapp").join(", "),
    groupName,
    oneLine(formData.get("email")),
  ];
  if (!row[0]) return { ok: false, error: party ? "Type a name first." : "Enter the household's name." };
  if (!functions.length) return { ok: false, error: "Tick at least one function." };
  if (!row[9]) return { ok: false, error: "Choose how to send the invitation: card, WhatsApp or both." };
  if (row[9].includes("whatsapp") && !row[3]) return { ok: false, error: "Enter a phone number to invite them on WhatsApp." };
  const result = await saveImport(slug, `${header.join("\t")}\n${row.join("\t")}`);
  if (!result.ok && result.check?.counts.exists) {
    return {
      ...result,
      error: party
        ? "This family is already on the guest list (same mobile, or same name with no different mobile or location). Nothing was added."
        : "This household is already on the guest list (same mobile, or same name with no different mobile or location, on this side). Nothing was added.",
    };
  }
  // The place in Marathi (owner, 19 Nov): kept per event, keyed by the place as typed
  // (Event settings → Places in Marathi). Only the owner may change that list.
  const place = row[4];
  const placeMr = oneLine(formData.get("locationMr")).slice(0, 80);
  if (result.ok && place && placeMr) {
    if (gate.ok && gate.host.canManage) {
      const before = await setPlaceNameMr(gate.host.event.id, place, placeMr);
      revalidatePath("/host", "layout");
      if (before && before !== placeMr) return { ...result, placeNote: `The second-language spelling of ${place} was updated for every household there.` };
    } else if (gate.ok && gate.host.event.placeNamesMr[place] !== placeMr) {
      return { ...result, placeNote: "The place in the second language wasn't saved: only the owner can save a new one." };
    }
  }
  return result;
}
