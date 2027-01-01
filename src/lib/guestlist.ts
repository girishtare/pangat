import type { Bilingual, Side } from "./types";
import { readEmails } from "./emails";
import { parseInviteBy } from "./invites";
import { COUNTRIES, joinPhone } from "./phone";
import { SIDE_IN_TEXT } from "./sides";

/**
 * Guest list import: turn rows pasted from a sheet into households.
 *
 * One row per household (one card). A header row names the columns; only
 * "Name" is required. Columns, in any order:
 *   Name | Marathi name | Side | Mobile | Location | <one column per function> | Guest Count | Comments / Notes
 * Location: where the household stays, a short place ("Borivali, Mumbai"), not an address.
 * Function columns (the template's way, owner 12 Nov): a column headed with
 * the function's name; "Yes" (or ✓, x, हो) invites the household, blank or
 * "No" doesn't. A household must be invited to at least one.
 * Older sheets and pastes may instead have one "Functions" column: names
 * separated by commas, or blank / "all" for every function.
 *
 * Pure logic, no database: the caller passes in the event's functions, the
 * host's side and the households that already exist.
 */

export const MAX_IMPORT_ROWS = 1000;
export const MAX_CAP = 30;
export const MAX_LOCATION = 80;
export const MAX_NOTES = 500;

export interface FunctionRef {
  id: string;
  name: Bilingual;
}

export interface HouseholdDraft {
  /** null on events without sides. */
  side: Side | null;
  /** Their group on those events (null: none). */
  groupId?: string | null;
  nameEn: string;
  nameMr: string | null;
  /** E.164, e.g. +919876543210. */
  mobile: string | null;
  softCap: number | null;
  /** Where they stay, e.g. "Borivali, Mumbai". */
  location: string | null;
  notes: string | null;
  functionIds: string[];
  /** The household's language (slip, WhatsApp text, guest page); left out = Both. */
  slipLang?: "both" | "en" | "mr";
  /** How they are to be invited; left out = card only. */
  inviteBy?: { card: boolean; wa: boolean };
  /** For signing in, on the events that have it. */
  emails?: string[];
}

/** "English", "Marathi", "Both" (or en / mr / मराठी …) → the stored value; blank → null; unreadable → undefined. */
export function parseLanguage(raw: string): "both" | "en" | "mr" | null | undefined {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (["english", "en", "eng", "इंग्रजी"].includes(v)) return "en";
  if (["marathi", "mr", "मराठी", "hindi", "hi", "हिन्दी", "हिंदी"].includes(v)) return "mr";
  if (["both", "english and marathi", "marathi and english", "english & marathi", "marathi & english", "दोन्ही"].includes(v)) return "both";
  return undefined;
}

export interface ExistingHousehold {
  side: Side | null;
  nameEn: string;
  mobile: string | null;
  location?: string | null;
  emails?: string[];
}

export type RowStatus = "new" | "exists" | "error";

export interface RowResult {
  /** Row number as the host sees it in their sheet (header = 1). */
  line: number;
  label: string;
  status: RowStatus;
  draft: HouseholdDraft | null;
  errors: string[];
  warnings: string[];
  /** What the row says, for correcting it on the spot (events without sides). */
  cells?: Record<FixField, string>;
  /** A group the event doesn't have yet. */
  unknownGroup?: string;
}

export type FixField = "name" | "group" | "mobile" | "cap";

export interface SheetCheck {
  /** Set when the sheet cannot be read at all (no header, no Name column, too many rows). */
  problem: string | null;
  rows: RowResult[];
  counts: { new: number; exists: number; error: number };
}

type Field = "nameEn" | "nameMr" | "group" | "side" | "mobile" | "location" | "functions" | "cap" | "notes" | "lang" | "inviteBy" | "country" | "email";

const HEADER_ALIASES: Record<Field, string[]> = {
  nameEn: ["name", "household", "householdname", "nameenglish", "englishname", "family", "familyname", "guest", "guestname"],
  nameMr: ["marathiname", "namemarathi", "marathi", "hindiname", "namehindi", "hindi", "नाव", "मराठीनाव"],
  side: ["side", "बाजू"],
  group: ["group", "गट"],
  mobile: ["mobile", "mobileno", "mobilenumber", "phone", "phoneno", "phonenumber", "whatsapp", "whatsappnumber", "number", "contact", "मोबाईल"],
  functions: ["functions", "function", "invitedto", "events", "event", "invited"],
  cap: ["guestcount", "cap", "softcap", "max", "maxpeople", "maxheads", "limit", "people"],
  location: ["location", "place", "city", "town", "village", "area", "stays", "staysat", "from", "गाव", "ठिकाण"],
  notes: ["commentsnotes", "comments", "comment", "notes", "note", "remarks", "remark", "टीप", "शेरा"],
  lang: ["language", "lang", "sliplanguage", "भाषा"],
  inviteBy: ["sendtheinvitationby", "sendinvitationby", "inviteby", "invitationmode", "invitemode", "invitevia", "sendby", "invitation"],
  email: ["email", "emails", "emailaddress", "emailid", "mail", "personalemail", "ईमेल"],
  country: ["countrycode", "country", "isd", "isdcode", "dialcode"],
};

const headerKey = (s: string) => s.trim().toLowerCase().replace(/[\s_().'’:/-]/g, "");

const YES = new Set(["yes", "y", "✓", "✔", "x", "true", "1", "हो", "होय"]);
const NO = new Set(["no", "n", "false", "0", "नाही"]);
/** Words that mark a column as a function column (not numbers, so a Count column isn't mistaken for one). */
const YES_NO_WORDS = new Set(["yes", "no", "y", "n", "✓", "✔", "हो", "होय", "नाही"]);

/** A function column's cell: true = invited, false = not, null = unreadable. */
export function parseInvited(raw: string): boolean | null {
  const s = raw.trim().toLowerCase();
  if (s === "" || NO.has(s)) return false;
  if (YES.has(s)) return true;
  return null;
}

/** Split pasted text into rows of cells. Tab-separated (copied from a sheet) or CSV. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const delim = firstLine.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") {
      quoted = true;
    } else if (c === delim) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Indian mobile numbers become +91XXXXXXXXXX; numbers written with another
 * country code (+44..., 0044...) are kept. Blank is allowed (null).
 */
export function normaliseMobile(raw: string): { ok: true; value: string | null } | { ok: false } {
  let s = raw.trim().replace(/[\s().\-/]/g, "");
  if (s === "") return { ok: true, value: null };
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("+")) {
    if (!/^\+[1-9]\d{7,14}$/.test(s)) return { ok: false }; // no country code starts with 0
    if (s.startsWith("+91")) return /^\+91[6-9]\d{9}$/.test(s) ? { ok: true, value: s } : { ok: false };
    return { ok: true, value: s };
  }
  if (!/^\d+$/.test(s)) return { ok: false };
  if (/^[6-9]\d{9}$/.test(s)) return { ok: true, value: "+91" + s };
  if (/^0[6-9]\d{9}$/.test(s)) return { ok: true, value: "+91" + s.slice(1) };
  if (/^91[6-9]\d{9}$/.test(s)) return { ok: true, value: "+" + s };
  return { ok: false };
}

/** A Country code cell → the country (ISO), null if blank, undefined if unreadable. "+1" means the United States. */
export function parseCountry(raw: string): string | null | undefined {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  const code = /^\+?\s*(\d{1,4})\b/.exec(v)?.[1];
  if (code) {
    const c = COUNTRIES.find((x) => x.code === code && (code !== "1" || x.iso === "US"));
    return c ? c.iso : undefined;
  }
  const byName = COUNTRIES.find((x) => x.name.toLowerCase() === v || x.iso.toLowerCase() === v);
  if (byName) return byName.iso;
  if (["uae", "emirates", "dubai"].includes(v)) return "AE";
  if (["uk", "england", "britain"].includes(v)) return "GB";
  if (["usa", "america"].includes(v)) return "US";
  return undefined;
}

export function parseSide(raw: string): Side | null {
  const s = raw.trim().toLowerCase().replace(/['’]s$/, "").replace(/[^a-zऀ-ॿ]/g, "");
  if (["bride", "b", "brides", "वधू", "वधु", "मुलगी"].includes(s)) return "bride";
  if (["groom", "g", "grooms", "वर", "मुलगा"].includes(s)) return "groom";
  return null;
}

const nameKey = (s: string) => s.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
const placeKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, "");

/**
 * Same household? Same side and name, and neither the mobile nor the location
 * tells them apart (owner, 12 Nov: two families can share a name). A blank
 * mobile or location doesn't count as different.
 */
export function sameHousehold(
  a: { side: Side | null; nameEn: string; mobile: string | null; location?: string | null },
  b: { side: Side | null; nameEn: string; mobile: string | null; location?: string | null },
): boolean {
  if (a.side !== b.side || nameKey(a.nameEn) !== nameKey(b.nameEn)) return false;
  if (a.mobile && b.mobile && a.mobile !== b.mobile) return false;
  if (a.location && b.location && placeKey(a.location) !== placeKey(b.location)) return false;
  return true;
}

export function checkSheet(input: {
  text: string;
  functions: FunctionRef[];
  /** null = the host may add to both sides. */
  hostSide: Side | null;
  existing: ExistingHousehold[];
  /** Set for events without sides: their groups. */
  groups?: { id: string; name: string }[] | null;
  /** The event uses guests' emails; otherwise an Email column is ignored. */
  emails?: boolean;
  /** Each invitation is for one person: guest counts are left out. */
  onePerson?: boolean;
}): SheetCheck {
  const empty = (problem: string): SheetCheck => ({ problem, rows: [], counts: { new: 0, exists: 0, error: 0 } });
  const table = parseTable(input.text);
  const headerIndex = table.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (headerIndex < 0) return empty("Paste the guest list, starting with the header row (Name, Side, Mobile, …).");

  const header = table[headerIndex].map(headerKey);
  const col: Partial<Record<Field, number>> = {};
  (Object.keys(HEADER_ALIASES) as Field[]).forEach((field) => {
    const i = header.findIndex((h) => HEADER_ALIASES[field].includes(h));
    if (i >= 0) col[field] = i;
  });
  if (col.nameEn === undefined) {
    return empty('The first row must be a header with a "Name" column. Copy the header row together with the guests.');
  }
  const sided = !input.groups;
  if (sided && col.side === undefined && input.hostSide === null) {
    return empty('Add a "Side" column (bride or groom) so each household lands on the right side.');
  }

  const dataRows = table.slice(headerIndex + 1);
  if (dataRows.filter((r) => r.some((c) => c.trim() !== "")).length > MAX_IMPORT_ROWS) {
    return empty(`Import at most ${MAX_IMPORT_ROWS} households at a time.`);
  }

  const fnByName = new Map<string, FunctionRef>();
  for (const f of input.functions) {
    fnByName.set(f.name.en.trim().toLowerCase(), f);
    if (f.name.mr) fnByName.set(f.name.mr.trim(), f);
  }
  const allFunctionIds = input.functions.map((f) => f.id);
  const functionList = input.functions.map((f) => f.name.en).join(", ");

  // One column per function: a header that is a function's English or Marathi name
  // (and not already one of the fields above).
  const taken = new Set(Object.values(col));
  const fnCols: { index: number; fn: FunctionRef }[] = [];
  const fnUsed = new Set<string>();
  table[headerIndex].forEach((raw, index) => {
    if (taken.has(index) || !raw.trim()) return;
    const key = headerKey(raw);
    const fn = input.functions.find((f) => !fnUsed.has(f.id) && (headerKey(f.name.en) === key || (!!f.name.mr && f.name.mr.trim() === raw.trim())));
    if (fn) {
      fnUsed.add(fn.id);
      fnCols.push({ index, fn });
    }
  });
  const byColumns = fnCols.length > 0;

  // A column of Yes / No answers whose header isn't one of this event's functions:
  // a function renamed since the template was downloaded. Ignoring it would drop
  // those invitations silently, so stop. (Other extra columns, like Notes, are ignored.)
  const fnTaken = new Set(fnCols.map((c) => c.index));
  for (let index = 0; index < table[headerIndex].length; index++) {
    const head = table[headerIndex][index].trim();
    if (!head || taken.has(index) || fnTaken.has(index)) continue;
    const values = dataRows.map((r) => (r[index] ?? "").trim().toLowerCase()).filter(Boolean);
    if (values.length && values.every((v) => YES_NO_WORDS.has(v))) {
      return empty(
        `Column "${head}" isn't one of this event's functions (${functionList || "none yet"}). Rename the column to match, or download a fresh template.`,
      );
    }
  }

  const existingByMobile = new Map(input.existing.filter((e) => e.mobile).map((e) => [e.mobile as string, e]));
  const seenMobile = new Map<string, number>();
  const emailOf = new Map(input.existing.flatMap((e) => (e.emails ?? []).map((x) => [x, e.nameEn] as const)));
  const seenRows: { line: number; side: Side | null; nameEn: string; mobile: string | null; location: string | null }[] = [];

  const rows: RowResult[] = [];
  dataRows.forEach((cells, i) => {
    if (!cells.some((c) => c.trim() !== "")) return; // blank line
    const line = headerIndex + i + 2;
    const cell = (f: Field) => (col[f] === undefined ? "" : (cells[col[f] as number] ?? "").trim());
    const errors: string[] = [];
    const warnings: string[] = [];

    const nameEn = cell("nameEn").replace(/\s+/g, " ");
    if (!nameEn) errors.push("Name is missing.");
    else if (nameEn.length > 120) errors.push("Name is longer than 120 characters.");
    const nameMr = cell("nameMr").replace(/\s+/g, " ") || null;
    if (nameMr && nameMr.length > 120) errors.push("Marathi name is longer than 120 characters.");

    let side: Side | null = null;
    const sideRaw = cell("side");
    let groupId: string | null = null;
    let unknownGroup: string | undefined;
    if (!sided) {
      const groupRaw = cell("group");
      if (groupRaw) {
        groupId = input.groups!.find((g) => g.name.toLowerCase() === groupRaw.toLowerCase())?.id ?? null;
        if (!groupId) {
          unknownGroup = groupRaw.replace(/\s+/g, " ");
          errors.push(`${unknownGroup} isn't a group yet.`);
        }
      }
    } else if (sideRaw) {
      side = parseSide(sideRaw);
      if (!side) errors.push(`Side "${sideRaw}" is not bride or groom.`);
    } else if (input.hostSide) {
      side = input.hostSide;
    } else {
      errors.push("Side is missing (bride or groom).");
    }
    if (side && input.hostSide && side !== input.hostSide) {
      errors.push(`You can only add households to the ${SIDE_IN_TEXT[input.hostSide]}.`);
    }

    // Country code column (owner, 14 Nov): "+971 United Arab Emirates", "+971", "UAE"…; blank = India.
    const countryRaw = cell("country");
    const iso = parseCountry(countryRaw);
    if (iso === undefined) errors.push(`Country code "${countryRaw}" isn't one on the list.`);
    const typedMobile = cell("mobile");
    const mobileRaw = iso && typedMobile ? joinPhone(iso, typedMobile) : typedMobile;
    const mob = normaliseMobile(mobileRaw);
    let mobile: string | null = null;
    if (!mob.ok) errors.push(`Mobile "${mobileRaw}" doesn't look like a phone number.`);
    else mobile = mob.value;
    if (mob.ok && !mobile) warnings.push(`No mobile number: this ${sided ? "household" : input.onePerson ? "guest" : "family"} can't get a WhatsApp reminder.`);

    let functionIds = allFunctionIds;
    const fnRaw = cell("functions");
    if (byColumns) {
      const ids = new Set<string>();
      for (const { index, fn } of fnCols) {
        const raw = (cells[index] ?? "").trim();
        const v = parseInvited(raw);
        if (v === null) errors.push(`Under "${fn.name.en}", "${raw}" should be Yes or blank.`);
        else if (v) ids.add(fn.id);
      }
      functionIds = allFunctionIds.filter((id) => ids.has(id));
      if (fnRaw) warnings.push('The "Functions" column is ignored: the Yes columns say which functions.');
      if (functionIds.length === 0 && !errors.length) errors.push("Not invited to any function: put Yes under at least one.");
    } else if (fnRaw && fnRaw.trim().toLowerCase() !== "all") {
      const ids = new Set<string>();
      for (const part of fnRaw.split(/[,;/\n]/).map((p) => p.trim()).filter(Boolean)) {
        const f = fnByName.get(part.toLowerCase()) ?? fnByName.get(part);
        if (f) ids.add(f.id);
        else errors.push(`Function "${part}" isn't one of: ${functionList}.`);
      }
      functionIds = allFunctionIds.filter((id) => ids.has(id));
    }
    if (functionIds.length === 0 && !errors.length) errors.push("Not invited to any function.");

    const location = cell("location").replace(/\s+/g, " ") || null;
    if (location && location.length > MAX_LOCATION) errors.push(`Location is longer than ${MAX_LOCATION} characters (just the place, e.g. "Borivali, Mumbai").`);
    const notes = cell("notes").replace(/\s+/g, " ") || null;
    if (notes && notes.length > MAX_NOTES) errors.push(`Comments / Notes is longer than ${MAX_NOTES} characters.`);

    const langRaw = cell("lang");
    const slipLang = parseLanguage(langRaw);
    if (slipLang === undefined) errors.push(`Language "${langRaw}" should be English, Marathi or Both.`);
    const inviteRaw = cell("inviteBy");
    const inviteBy = parseInviteBy(inviteRaw);
    if (inviteBy === undefined) errors.push(`Send the invitation by "${inviteRaw}" should be Card, WhatsApp, or Card & WhatsApp.`);
    if (inviteBy?.wa && !mobile) errors.push("WhatsApp invitation needs a mobile number.");
    // No slips on these events: WhatsApp when there is a mobile, else by hand ("card").
    const invite = inviteBy ?? (sided ? null : { card: !mobile, wa: !!mobile });

    let softCap: number | null = null;
    // Only the person invited: a count in an older file is left out.
    const capRaw = input.onePerson ? "" : cell("cap");
    if (capRaw) {
      const n = Number(capRaw);
      if (!Number.isInteger(n) || n < 1 || n > MAX_CAP) errors.push(`Guest Count "${capRaw}" should be a whole number from 1 to ${MAX_CAP}.`);
      else softCap = n;
    }

    // Duplicates inside the pasted sheet.
    if (mobile) {
      const prev = seenMobile.get(mobile);
      if (prev) errors.push(`Same mobile as row ${prev}.`);
      else seenMobile.set(mobile, line);
    }
    if ((side || !sided) && nameEn) {
      const me = { side, nameEn, mobile, location };
      const prev = seenRows.find((r) => sameHousehold(r, me));
      if (prev) errors.push(`Same name${sided ? " and side" : ""} as row ${prev.line}, with no different mobile or location to tell them apart.`);
      seenRows.push({ line, ...me });
    }

    let emails: string[] | undefined;
    if (input.emails) {
      const read = readEmails(cell("email"));
      if (!read.ok) errors.push(read.error);
      else emails = read.value;
    }

    // Already in the guest list?
    let status: RowStatus = errors.length ? "error" : "new";
    if (status === "new" && (side || !sided)) {
      const byMobile = mobile ? existingByMobile.get(mobile) : undefined;
      const byName = input.existing.find((e) => sameHousehold(e, { side, nameEn, mobile, location }));
      if (byName || (byMobile && byMobile.side === side)) {
        status = "exists";
        warnings.push("Already in the guest list; skipped.");
      } else if (byMobile?.side) {
        warnings.push(`This mobile is also on the ${SIDE_IN_TEXT[byMobile.side]}. They may be counted twice.`);
      }
    }
    // Two families with one email couldn't be told apart when it signs in.
    if (status === "new" && emails) {
      const clash = emails.find((e) => emailOf.has(e));
      if (clash) {
        status = "error";
        errors.push(`${clash} is already saved for ${emailOf.get(clash)}.`);
      } else for (const e of emails) emailOf.set(e, nameEn);
    }

    rows.push({
      line,
      label: nameEn || `(row ${line})`,
      status,
      draft:
        status === "error" || (sided && !side)
          ? null
          : { side, ...(sided ? {} : { groupId }), nameEn, nameMr, mobile, softCap, location, notes, functionIds, ...(slipLang ? { slipLang } : {}), ...(invite ? { inviteBy: invite } : {}), ...(emails ? { emails } : {}) },
      errors,
      warnings,
      ...(sided ? {} : { cells: { name: nameEn, group: cell("group"), mobile: cell("mobile"), cap: input.onePerson ? "" : cell("cap") } }),
      ...(unknownGroup ? { unknownGroup } : {}),
    });
  });

  if (rows.length === 0) return empty("There are no guests under the header row.");
  const counts = { new: 0, exists: 0, error: 0 };
  for (const r of rows) counts[r.status]++;
  return { problem: null, rows, counts };
}

/* ---------- Correcting a sheet on the spot ---------- */

const FIX_HEADER: Record<FixField, { field: Field; title: string }> = {
  name: { field: "nameEn", title: "Name" },
  group: { field: "group", title: "Group" },
  mobile: { field: "mobile", title: "Mobile" },
  cap: { field: "cap", title: "Guest Count" },
};

const tsv = (table: string[][]) => table.map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");

/** The sheet with some rows corrected. `line` is the row number as checkSheet reports it. */
export function editRows(text: string, edits: Record<number, Partial<Record<FixField, string>>>): string {
  const table = parseTable(text);
  const headerIndex = table.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (headerIndex < 0) return text;
  for (const [line, changes] of Object.entries(edits)) {
    const row = table[Number(line) - 1];
    if (!row) continue;
    for (const [key, value] of Object.entries(changes) as [FixField, string][]) {
      const { field, title } = FIX_HEADER[key];
      let i = table[headerIndex].map(headerKey).findIndex((h) => HEADER_ALIASES[field].includes(h));
      if (i < 0) i = table[headerIndex].push(title) - 1;
      while (row.length < i) row.push("");
      row[i] = value;
    }
  }
  return tsv(table);
}

/** The sheet with those rows blanked (blank rows are skipped, so row numbers stay put). */
export function dropRows(text: string, lines: number[]): string {
  return tsv(parseTable(text).map((r, i) => (lines.includes(i + 1) ? r.map(() => "") : r)));
}

/* ---------- Excel files ---------- */

/** Name of the sheet in our template that holds the guests. Other sheets are instructions. */
export const TEMPLATE_SHEET = "Guests";

type CellValue = string | number | boolean | Date | null | undefined;

/** Picks the "Guests" sheet if there is one, otherwise the first sheet. */
export function pickSheet<T extends { sheet: string; data: CellValue[][] }>(sheets: T[]): T | null {
  return sheets.find((s) => s.sheet.trim().toLowerCase() === TEMPLATE_SHEET.toLowerCase()) ?? sheets[0] ?? null;
}

function cellText(v: CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  // Excel often stores a mobile number as a number: 9876543210, never 9.87654321E9.
  if (typeof v === "number") return Number.isInteger(v) ? v.toFixed(0) : String(v);
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
}

/** Rows from a spreadsheet → tab-separated text, the same shape as a paste. */
export function rowsToText(rows: CellValue[][]): string {
  return rows.map((r) => r.map((c) => cellText(c).replace(/[\t\r\n]+/g, " ").trim()).join("\t")).join("\n");
}
