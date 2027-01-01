import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Method } from "../expenses";
import { EMPTY_BOOK, type Advance, type Ask, type AskMode, type DropOut, type ExpenseRow, type Family, type Person, type SharedBook, type SharedExpense } from "../sharedExpenses";
import { admin } from "./admin";
import { removeBillFiles } from "./expenses";

// Expenses of every event that isn't a wedding (migration 0040). Reads go
// through the owner's own session, so row-level security applies; writes use
// the service role after the action has checked the owner.

const num = (v: unknown) => (v == null ? null : Number(v));

export async function loadBook(client: SupabaseClient, eventId: string): Promise<SharedBook> {
  const from = (table: string, columns: string) => client.from(table).select(columns).eq("event_id", eventId);
  const [settings, people, expenses, advances, settlements, claims, changes] = await Promise.all([
    from("shared_settings", "splitting, settling, ask_mode, ask_paise, ask_by, ask_why, ask_upi, seen_at").maybeSingle(),
    from("shared_people", "id, is_host, household_id, contact_id, name, mobile, family_size, size_own, nonveg, sharing, dropped_out, kept_paise, asked, ask_paise, ask_sent_at, upi"),
    from(
      "shared_expenses",
      "id, version, title, vendor, function_id, category, amount_paise, split, due_date, notes, bill_path, price_paise, discount_kind, discount_value, gst_bp, gst_included, created_at, added_by, shared_shares(person_id, sort_order, weight, share_paise, is_set), shared_payments(person_id, sort_order, amount_paise, paid_on, method)",
    ).order("created_at"),
    from("shared_advances", "person_id, amount_paise, paid_on, method").order("created_at"),
    from("shared_settlements", "id, from_person, to_person, amount_paise").order("created_at"),
    from("shared_claims", "id, kind, from_person, to_person, amount_paise, method").order("created_at"),
    from("shared_changes", "id, by_name, what, at").order("at", { ascending: false }).limit(300),
  ]);
  for (const r of [settings, people, expenses, advances, settlements, claims, changes]) if (r.error) throw new Error(`expenses lookup failed: ${r.error.message}`);
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const s = settings.data as any;
  const inOrder = (rows: any[] | null) => [...(rows ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return {
    splitting: s?.splitting ?? EMPTY_BOOK.splitting,
    settling: s?.settling ?? null,
    ask: s?.ask_mode ? { mode: s.ask_mode as AskMode, rate: num(s.ask_paise), by: s.ask_by, why: s.ask_why, upi: s.ask_upi } : null,
    people: ((people.data ?? []) as any[]).map(
      (p): Person => ({
        id: p.id,
        host: p.is_host,
        householdId: p.household_id,
        contactId: p.contact_id,
        name: p.name,
        mobile: p.mobile,
        size: p.family_size,
        sizeOwn: p.size_own,
        nonveg: p.nonveg,
        sharing: p.sharing,
        out: p.dropped_out,
        kept: Number(p.kept_paise),
        asked: p.asked,
        askOwn: num(p.ask_paise),
        askSent: p.ask_sent_at !== null,
        upi: p.upi,
      }),
    ),
    expenses: ((expenses.data ?? []) as any[]).map(
      (e): SharedExpense => ({
        id: e.id,
        version: e.version,
        title: e.title,
        vendor: e.vendor,
        functionId: e.function_id,
        category: e.category,
        amount: Number(e.amount_paise),
        pricing:
          e.price_paise == null
            ? null
            : {
                price: Number(e.price_paise),
                discount: !e.discount_kind ? null : e.discount_kind === "pct" ? { kind: "pct", bp: Number(e.discount_value) } : { kind: "amount", paise: Number(e.discount_value) },
                gstBp: e.gst_bp,
                gstIncluded: e.gst_included,
              },
        split: e.split,
        dueDate: e.due_date,
        billPath: e.bill_path,
        notes: e.notes,
        createdAt: e.created_at,
        addedBy: e.added_by,
        shares: inOrder(e.shared_shares).map((x) => ({ person: x.person_id, weight: x.weight, share: Number(x.share_paise), set: x.is_set })),
        payments: inOrder(e.shared_payments).map((x) => ({ by: x.person_id, amount: Number(x.amount_paise), paidOn: x.paid_on, method: x.method as Method })),
      }),
    ),
    advances: ((advances.data ?? []) as any[]).map((a): Advance => ({ person: a.person_id, amount: Number(a.amount_paise), paidOn: a.paid_on, method: a.method })),
    settlements: ((settlements.data ?? []) as any[]).map((x) => ({ id: x.id, from: x.from_person, to: x.to_person, amount: Number(x.amount_paise) })),
    claims: ((claims.data ?? []) as any[]).map((x) => ({ id: x.id, kind: x.kind, from: x.from_person, to: x.to_person, amount: Number(x.amount_paise), method: x.method })),
    changes: ((changes.data ?? []) as any[]).map((x) => ({ id: x.id, by: x.by_name, what: x.what, at: x.at })),
    seenAt: s?.seen_at ?? null,
  };
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** Families that have replied, by name. */
export async function loadFamilies(client: SupabaseClient, eventId: string): Promise<Family[]> {
  const { data, error } = await client.from("households").select("id, name_en, mobile, responses(function_id, status, heads, nonveg)").eq("event_id", eventId).order("name_en").range(0, 9999);
  if (error) throw new Error(`families lookup failed: ${error.message}`);
  return (data ?? [])
    .filter((h) => h.responses.length > 0)
    .map((h) => {
      const yes = h.responses.filter((r) => r.status === "yes");
      const most = (list: number[], least: number) => Math.min(30, Math.max(least, ...list));
      return { id: h.id, name: h.name_en, mobile: h.mobile, coming: yes.length > 0, size: most(yes.map((r) => r.heads), 1), nonveg: most(yes.map((r) => r.nonveg), 0), heads: Object.fromEntries(yes.map((r) => [r.function_id, r.heads])) };
    });
}

/** Who makes a change, for the Changes list: the host (null) or the friend's name. */
export interface Actor {
  name: string | null;
  /** The friend's family in this event. */
  person?: string;
}
export const THE_HOST: Actor = { name: null };

export async function logChange(eventId: string, by: Actor, what: string): Promise<void> {
  const { error } = await admin().from("shared_changes").insert({ event_id: eventId, by_name: by.name, what });
  // The change itself is saved, so a missing line doesn't undo it.
  if (error) console.error("change not listed", error.message);
}

/** What to call the owner in messages: the name on People helping (kept in step with Event settings). Never any part of their email. */
export async function loadOwnerName(eventId: string, userId: string): Promise<string> {
  const { data } = await admin().from("helpers").select("full_name").eq("event_id", eventId).eq("host_user_id", userId).maybeSingle();
  const name = ((data?.full_name as string | null) ?? "").trim();
  return !name || name.includes("@") ? "You" : name;
}

/** Runs one of 0040's functions. "stale": something it relied on has changed. */
async function run(fn: string, args: Record<string, unknown>): Promise<{ data: unknown } | "stale"> {
  const { data, error } = await admin().rpc(fn, args);
  if (!error) return { data };
  // 23503: a person with money against them, or one who is gone.
  if (error.message.includes("changed_meanwhile") || error.code === "23503") return "stale";
  throw new Error(`${fn} failed: ${error.message}`);
}

/** The host as a person of this event, made if needed. Call before any other write. */
export async function ensureHost(eventId: string, name: string): Promise<string> {
  const { data, error } = await admin().rpc("shared_host", { p_event: eventId, p_name: name });
  if (error) throw new Error(`shared_host failed: ${error.message}`);
  return data as string;
}

export async function saveSharedExpense(eventId: string, userId: string, id: string | null, version: number, r: ExpenseRow, by: Actor, what: string | null): Promise<string | "stale"> {
  const d = r.pricing?.discount;
  const done = await run("save_logged_expense", {
    p_event: eventId,
    p_id: id,
    p_version: version,
    p_user: userId,
    p: {
      title: r.title,
      vendor: r.vendor,
      function_id: r.functionId,
      category: r.category,
      amount_paise: r.amount,
      split: r.split,
      due_date: r.dueDate,
      notes: r.notes,
      price_paise: r.pricing?.price ?? null,
      discount_kind: d?.kind ?? null,
      discount_value: !d ? null : d.kind === "pct" ? d.bp : d.paise,
      gst_bp: r.pricing?.gstBp ?? null,
      gst_included: r.pricing?.gstIncluded ?? false,
    },
    p_shares: r.shares,
    p_payments: r.payments,
    p_added_by: by.person ?? null,
    p_by: by.name,
    p_what: what,
  });
  return done === "stale" || !done.data ? "stale" : (done.data as string);
}

/** `version` null: whatever its version. False: it was changed or deleted meanwhile. */
export async function deleteSharedExpense(eventId: string, id: string, version: number | null, by: Actor, what: string): Promise<boolean> {
  const { data, error } = await admin().rpc("delete_logged_expense", { p_event: eventId, p_id: id, p_version: version, p_by: by.name, p_what: what });
  if (error) throw new Error(`deleting the expense failed: ${error.message}`);
  const gone = (data ?? []) as { bill_path: string | null }[];
  await removeBillFiles(gone.map((r) => r.bill_path).filter((p): p is string => !!p));
  return gone.length > 0;
}

export type PersonRow = Pick<Person, "id" | "householdId" | "contactId" | "name" | "mobile" | "size" | "sizeOwn" | "nonveg" | "sharing">;

export async function savePeople(
  eventId: string,
  people: PersonRow[],
  start: boolean,
  share: { id: string; version: number; shares: SharedExpense["shares"] }[],
): Promise<boolean> {
  return (await run("save_shared_people", { p_event: eventId, p_people: people, p_start: start, p_share: share })) !== "stale";
}

export async function dropPerson(eventId: string, id: string, d: DropOut): Promise<boolean> {
  return (await run("drop_shared_person", { p_event: eventId, p_person: id, p_kept: d.kept, p_changes: d.changes })) !== "stale";
}

export async function saveAsk(eventId: string, ask: Ask, settling: boolean | null, people: { id: string; amount: number | null }[]): Promise<void> {
  await run("save_shared_ask", { p_event: eventId, p: { ...ask, settling }, p_people: people });
}

export async function updateSettings(eventId: string, change: { splitting?: boolean; settling?: boolean; seen_at?: string }): Promise<void> {
  const { error } = await admin().from("shared_settings").update(change).eq("event_id", eventId);
  if (error) throw new Error(`saving the setting failed: ${error.message}`);
}

export async function markAskSent(eventId: string, person: string): Promise<void> {
  const { error } = await admin().from("shared_people").update({ ask_sent_at: new Date().toISOString() }).eq("event_id", eventId).eq("id", person);
  if (error) throw new Error(`recording the request failed: ${error.message}`);
}

export async function addAdvance(eventId: string, a: Advance): Promise<void> {
  const { error } = await admin().from("shared_advances").insert({ event_id: eventId, person_id: a.person, amount_paise: a.amount, paid_on: a.paidOn, method: a.method });
  if (error) throw new Error(`saving the advance failed: ${error.message}`);
}

export async function removeAdvances(eventId: string, person: string): Promise<void> {
  const { error } = await admin().from("shared_advances").delete().eq("event_id", eventId).eq("person_id", person);
  if (error) throw new Error(`removing the advance failed: ${error.message}`);
}

export async function addSharedSettlement(eventId: string, t: { from: string; to: string; amount: number }): Promise<void> {
  const { error } = await admin().from("shared_settlements").insert({ event_id: eventId, from_person: t.from, to_person: t.to, amount_paise: t.amount });
  if (error) throw new Error(`saving the payment failed: ${error.message}`);
}

export async function removeSharedSettlement(eventId: string, id: string): Promise<void> {
  const { error } = await admin().from("shared_settlements").delete().eq("event_id", eventId).eq("id", id);
  if (error) throw new Error(`removing the payment failed: ${error.message}`);
}

/* ---------- "I've paid" ---------- */

/** False: already marked. */
export async function addClaim(eventId: string, c: { kind: "settle" | "advance"; from: string; to: string; amount: number; method: "upi" | "cash" }): Promise<boolean> {
  const { error } = await admin().from("shared_claims").insert({ event_id: eventId, kind: c.kind, from_person: c.from, to_person: c.to, amount_paise: c.amount, method: c.method });
  if (error?.code === "23505") return false;
  if (error) throw new Error(`marking as paid failed: ${error.message}`);
  return true;
}

/** Takes "I've paid" back, or says it hasn't arrived. Only matching ones. */
export async function removeClaims(eventId: string, match: { id?: string; from?: string; to?: string; kind?: "settle" | "advance" }): Promise<void> {
  let q = admin().from("shared_claims").delete().eq("event_id", eventId);
  if (match.id) q = q.eq("id", match.id);
  if (match.from) q = q.eq("from_person", match.from);
  if (match.to) q = q.eq("to_person", match.to);
  if (match.kind) q = q.eq("kind", match.kind);
  const { error } = await q;
  if (error) throw new Error(`taking the payment back failed: ${error.message}`);
}

/** It arrived: the claim becomes a real payment. `to`: only one made to this person; null for the host, who may confirm any. */
export async function confirmClaim(eventId: string, id: string, to: string | null, on: string, by: Actor, what: string): Promise<boolean> {
  const { data, error } = await admin().rpc("confirm_shared_claim", { p_event: eventId, p_claim: id, p_to: to, p_on: on, p_by: by.name, p_what: what });
  if (error) throw new Error(`confirming the payment failed: ${error.message}`);
  return data === true;
}

export async function saveUpi(eventId: string, person: string, upi: string | null): Promise<void> {
  const { error } = await admin().from("shared_people").update({ upi }).eq("event_id", eventId).eq("id", person);
  if (error) throw new Error(`saving the UPI ID failed: ${error.message}`);
}
