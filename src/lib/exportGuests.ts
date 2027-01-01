import "server-only";
import ExcelJS from "exceljs";
import type { Bilingual, Side } from "./types";
import { SIDE_NAME } from "./sides";

export interface ExportFunction {
  id: string;
  name: Bilingual;
  catered: boolean;
  vegOnly: boolean;
}

export interface ExportReply {
  functionId: string;
  status: string;
  heads: number;
  veg: number;
}

export interface ExportHousehold {
  /** null on events without sides. */
  side: Side | null;
  groupId?: string | null;
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  location: string | null;
  softCap: number | null;
  notes: string | null;
  emails?: string[];
  shortCode: string;
  slipLang: "both" | "en" | "mr";
  invite: { card: boolean; wa: boolean; cardSent: boolean; waSent: boolean };
  functionIds: string[];
  replies: ExportReply[];
}

const SLIP: Record<ExportHousehold["slipLang"], string> = { both: "English and Marathi", en: "English", mr: "Marathi" };
/** "Card (sent) · WhatsApp (not sent)". */
const inviteCell = (m: ExportHousehold["invite"]) =>
  [m.card ? `Card (${m.cardSent ? "sent" : "not sent"})` : null, m.wa ? `WhatsApp (${m.waSent ? "sent" : "not sent"})` : null].filter(Boolean).join(" · ");

/** One function's reply as a short cell: "Yes · 4 (2 veg)", "No", "Waiting", or blank when not invited. */
export function replyCell(fn: ExportFunction, invited: boolean, r: ExportReply | undefined, one = false): string {
  if (!invited) return "";
  if (!r) return "Waiting";
  if (r.status !== "yes") return "No";
  if (one) return !fn.catered || fn.vegOnly ? "Yes" : r.veg ? "Yes · veg" : "Yes · non-veg";
  if (!fn.catered || fn.vegOnly) return `Yes · ${r.heads}`;
  return `Yes · ${r.heads} (${r.veg} veg)`;
}

/**
 * The guest list as an Excel file (owner, 14 Nov): one row per household, in
 * name order, with what the Guest list shows plus each function's reply. The
 * sheet is called "Guest list", not "Guests", so it can't be imported back by
 * mistake: re-importing would risk second copies with new codes, now that
 * slips are printed.
 */
export async function buildGuestExport(opts: { eventName: Bilingual; functions: ExportFunction[];
  households: ExportHousehold[];
  /** Set for events without sides: their groups. */
  groups?: { id: string; name: string }[] | null;
  /** No second language: leave out the Marathi name and slip language. */
  englishOnly?: boolean;
  /** The event uses guests' emails. */
  emails?: boolean;
  /** Each invitation is for one person: no guest count, and replies say just the food. */
  onePerson?: boolean;
  /** The second language's name, for the column heading and the language cells. */
  secondName?: string;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pangat";
  wb.created = new Date();
  const ws = wb.addWorksheet("Guest list", { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });

  const fns = opts.functions;
  const groups = opts.groups;
  const second = opts.secondName ?? "Marathi";
  const sorted = [...opts.households].sort((a, b) => a.nameEn.localeCompare(b.nameEn, "en", { sensitivity: "base", numeric: true }));
  const replyColumns = fns.map((f, i) => ({ header: `Reply: ${f.name.en}`, key: `rep${i}`, width: Math.min(30, Math.max(16, f.name.en.length + 8)) }));
  const replies = (h: ExportHousehold) =>
    Object.fromEntries(fns.map((f, i) => [`rep${i}`, replyCell(f, h.functionIds.includes(f.id), h.replies.find((r) => r.functionId === f.id), opts.onePerson)]));

  if (groups) {
    ws.columns = [
      { header: "Name", key: "name", width: 32 },
      { header: `${second} name`, key: "nameMr", width: 32 },
      ...(groups.length ? [{ header: "Group", key: "group", width: 18 }] : []),
      { header: "Mobile", key: "mobile", width: 16, style: { numFmt: "@" } },
      ...(opts.emails ? [{ header: "Email", key: "email", width: 30 }] : []),
      { header: "Location", key: "location", width: 22 },
      { header: "Code", key: "code", width: 10 },
      ...(opts.onePerson ? [] : [{ header: "Guest Count", key: "cap", width: 12 }]),
      { header: "WhatsApp sent", key: "sent", width: 16 },
      ...replyColumns,
      { header: "Comments / Notes", key: "notes", width: 40 },
    ];
    for (const h of sorted) {
      ws.addRow({
        name: h.nameEn,
        nameMr: h.nameMr ?? "",
        group: groups.find((g) => g.id === h.groupId)?.name ?? "",
        mobile: h.mobile ?? "",
        email: (h.emails ?? []).join(", "),
        location: h.location ?? "",
        code: h.shortCode,
        cap: h.softCap,
        sent: !h.mobile ? "By hand" : h.invite.waSent ? "Yes" : "Not yet",
        notes: h.notes ?? "",
        ...replies(h),
      });
    }
  } else {
    addWeddingRows();
  }
  // Removed after the rows are in, so nothing else has to know.
  if (opts.englishOnly) {
    for (const key of ["slip", "nameMr"]) {
      const column = ws.columns.findIndex((c) => c.key === key);
      if (column >= 0) ws.spliceColumns(column + 1, 1);
    }
  }

  function addWeddingRows() {
    ws.columns = [
      { header: "Name", key: "name", width: 32 },
      { header: `${second} name`, key: "nameMr", width: 32 },
      { header: "Side", key: "side", width: 14 },
      { header: "Mobile", key: "mobile", width: 16, style: { numFmt: "@" } },
      { header: "Location", key: "location", width: 22 },
      { header: "Code", key: "code", width: 10 },
      ...fns.map((f, i) => ({ header: `Invited: ${f.name.en}`, key: `inv${i}`, width: Math.min(28, Math.max(12, f.name.en.length + 10)) })),
      { header: "Guest Count", key: "cap", width: 12 },
      { header: "Invitation mode", key: "invite", width: 30 },
      { header: "Slip language", key: "slip", width: 20 },
      ...replyColumns,
      { header: "Comments / Notes", key: "notes", width: 40 },
    ];

    for (const h of sorted) {
      const row: Record<string, string | number | null> = {
        name: h.nameEn,
        nameMr: h.nameMr ?? "",
        side: h.side ? SIDE_NAME[h.side] : "",
        mobile: h.mobile ?? "",
        location: h.location ?? "",
        code: h.shortCode,
        cap: h.softCap,
        invite: inviteCell(h.invite),
        slip: SLIP[h.slipLang].replace("Marathi", second),
        notes: h.notes ?? "",
      };
      fns.forEach((f, i) => {
        const invited = h.functionIds.includes(f.id);
        row[`inv${i}`] = invited ? "Yes" : "";
      });
      ws.addRow({ ...row, ...replies(h) });
    }
  }

  const header = ws.getRow(1);
  header.font = { bold: true };
  header.height = 22;
  header.alignment = { vertical: "middle", wrapText: true };
  header.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEADFC8" } };
    c.border = { bottom: { style: "thin", color: { argb: "FF7A1420" } } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
