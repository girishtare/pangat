import "server-only";
import ExcelJS from "exceljs";
import { breakdown, METHOD_LABEL, pctText } from "./expenses";
import { DATE_FORMAT, day, RUPEE_FORMAT, rupees, styleHeader } from "./exportExpenses";
import { advanceFrom, balances, dueOf, paidOf, SHARED_CATEGORY_LABEL, splitShort, whoPaysWhom, type SharedBook } from "./sharedExpenses";

/**
 * Expenses of an event that isn't a wedding, as an Excel file: Expenses and
 * Payments, and while the cost is split also Shares (each family's part of each
 * expense) and Settle up.
 */
export async function buildSharedExport({ functions, book }: { functions: { id: string; name: string }[]; book: SharedBook }): Promise<Buffer> {
  const split = book.splitting;
  const nameOf = (id: string) => book.people.find((p) => p.id === id)?.name ?? "";
  const fnName = (id: string | null) => functions.find((f) => f.id === id)?.name ?? "General";
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pangat";
  wb.created = new Date();
  const money = { numFmt: RUPEE_FORMAT };

  const ex = wb.addWorksheet("Expenses", { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  ex.columns = [
    { header: "Expense", key: "title", width: 28 },
    { header: "Vendor", key: "vendor", width: 24 },
    ...(functions.length > 1 ? [{ header: "Function", key: "fn", width: 14 }] : []),
    { header: "Category", key: "cat", width: 16 },
    { header: "Price", key: "price", width: 14, style: money },
    { header: "Discount", key: "discount", width: 14, style: money },
    { header: "GST rate", key: "gstRate", width: 10 },
    { header: "GST", key: "gst", width: 14, style: money },
    { header: "GST in price?", key: "gstMode", width: 14 },
    { header: "Total to pay", key: "amount", width: 14, style: money },
    ...(split ? [{ header: "Split", key: "split", width: 20 }] : []),
    { header: "Paid", key: "paid", width: 14, style: money },
    { header: "Still to pay", key: "due", width: 14, style: money },
    { header: "Rest due by", key: "dueDate", width: 14, style: { numFmt: DATE_FORMAT } },
    { header: "Notes", key: "notes", width: 40 },
  ];
  for (const e of book.expenses) {
    const b = e.pricing ? breakdown(e.pricing) : { price: e.amount, discount: 0, gst: 0 };
    const rate = e.pricing?.gstBp;
    ex.addRow({
      title: e.title,
      vendor: e.vendor ?? "",
      fn: fnName(e.functionId),
      cat: SHARED_CATEGORY_LABEL[e.category],
      price: rupees(b.price),
      discount: rupees(b.discount),
      gstRate: rate == null ? "" : `${pctText(rate)}%`,
      gst: rupees(b.gst),
      gstMode: rate == null ? "" : e.pricing?.gstIncluded ? "Included" : "Extra",
      amount: rupees(e.amount),
      split: splitShort(e, book.one),
      paid: rupees(paidOf(e)),
      due: rupees(dueOf(e)),
      dueDate: dueOf(e) > 0 ? day(e.dueDate) : null,
      notes: e.notes ?? "",
    });
  }
  const total = (of: (e: SharedBook["expenses"][number]) => number) => rupees(book.expenses.reduce((n, e) => n + of(e), 0));
  ex.addRow({ title: "Total", amount: total((e) => e.amount), paid: total(paidOf), due: total(dueOf) }).font = { bold: true };
  styleHeader(ex);

  const pay = wb.addWorksheet("Payments", { views: [{ state: "frozen", ySplit: 1 }] });
  pay.columns = [
    { header: "Expense", key: "title", width: 28 },
    { header: "Date", key: "date", width: 14, style: { numFmt: DATE_FORMAT } },
    { header: "Amount", key: "amount", width: 14, style: money },
    { header: "Paid by", key: "by", width: 24 },
    { header: "How", key: "how", width: 16 },
  ];
  for (const { e, p } of book.expenses.flatMap((x) => x.payments.map((p) => ({ e: x, p }))).sort((a, b) => a.p.paidOn.localeCompare(b.p.paidOn))) {
    pay.addRow({ title: e.title, date: day(p.paidOn), amount: rupees(p.amount), by: nameOf(p.by), how: METHOD_LABEL[p.method] });
  }
  styleHeader(pay);
  if (!split) return Buffer.from(await wb.xlsx.writeBuffer());

  const b = balances(book);
  const people = book.people.filter((p) => p.sharing || p.out);
  const sh = wb.addWorksheet("Shares", { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  sh.columns = [{ header: "Expense", key: "title", width: 28 }, ...people.map((p) => ({ header: p.name, key: p.id, width: 16, style: money }))];
  for (const e of book.expenses.filter((x) => x.split !== "none")) {
    sh.addRow({ title: e.title, ...Object.fromEntries(e.shares.map((s) => [s.person, rupees(s.share)])) });
  }
  if (people.some((p) => p.kept)) sh.addRow({ title: `Kept from ${book.one ? "guests" : "families"} who dropped out`, ...Object.fromEntries(people.map((p) => [p.id, rupees(b.get(p.id)!.full - sharesTotal(book, p.id))])) });
  sh.addRow({ title: "Total", ...Object.fromEntries(people.map((p) => [p.id, rupees(b.get(p.id)!.full)])) }).font = { bold: true };
  styleHeader(sh);

  const st = wb.addWorksheet("Settle up");
  st.columns = [
    { header: book.one ? "Guest" : "Family", key: "name", width: 28 },
    ...(book.one ? [] : [{ header: "People", key: "size", width: 10 }]),
    { header: "Share of what's paid", key: "share", width: 20, style: money },
    { header: "Paid on bills", key: "paid", width: 16, style: money },
    { header: "Advance given", key: "advance", width: 16, style: money },
    { header: "Balance (+ gets back, − owes)", key: "balance", width: 28, style: money },
  ];
  for (const p of people) {
    const x = b.get(p.id)!;
    st.addRow({ name: p.name, size: p.size, share: rupees(x.share), paid: rupees(x.paid), advance: rupees(advanceFrom(book, p.id)), balance: rupees(x.balance) });
  }
  styleHeader(st);
  const lines = (title: string, list: { from: string; to: string; amount: number }[]) => {
    if (!list.length) return;
    st.addRow([]);
    st.addRow([title]).font = { bold: true };
    for (const t of list) st.addRow([`${nameOf(t.from)} to ${nameOf(t.to)}`, null, rupees(t.amount)]);
  };
  lines("Payments to square up", whoPaysWhom(b));
  lines("Payments made", book.settlements);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const sharesTotal = (book: SharedBook, id: string) =>
  book.expenses.reduce((n, e) => n + (e.split === "none" ? 0 : (e.shares.find((s) => s.person === id)?.share ?? 0)), 0);
