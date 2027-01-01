"use server";

import { revalidatePath } from "next/cache";
import readExcelFile from "read-excel-file/node";
import { addFamily, checkRows, importRows, type AddResult, type SaveResult } from "@/lib/guestChanges";
import { pickSheet, rowsToText, type SheetCheck } from "@/lib/guestlist";
import { hostGate, type HostContext } from "@/lib/host";

const MAX_TEXT = 500_000;

export type CheckResult = { ok: true; check: SheetCheck } | { ok: false; error: string };
export type { SaveResult };

async function signedInHost(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const gate = await hostGate(slug);
  if (gate.ok) return { host: gate.host };
  if (gate.reason === "demo") return { error: "The guest list can't be changed in demo mode." };
  if (gate.reason === "not_host") return { error: "You are not a host of this event." };
  return { error: "Please sign in again." };
}

/** Read the pasted sheet and report what would happen. Writes nothing. */
export async function checkImport(slug: string, text: string): Promise<CheckResult> {
  if (typeof text !== "string" || text.length > MAX_TEXT) return { ok: false, error: "That paste is too large." };
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const { check } = await checkRows(who.host, text);
  return { ok: true, check };
}

/** Check again and, if every row is fine, add the new households. */
export async function saveImport(slug: string, text: string): Promise<SaveResult> {
  if (typeof text !== "string" || text.length > MAX_TEXT) return { ok: false, error: "That paste is too large." };
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const result = await importRows(who.host, text);
  if (result.ok) revalidatePath("/host", "layout");
  return result;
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

export type AddState = AddResult | null;

/** Add one late household. */
export async function addHousehold(slug: string, _prev: AddState, formData: FormData): Promise<AddState> {
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const result = await addFamily(who.host, formData);
  if (result.ok) revalidatePath("/host", "layout");
  return result;
}
