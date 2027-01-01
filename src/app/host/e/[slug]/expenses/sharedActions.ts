"use server";

import { revalidatePath } from "next/cache";
import * as changes from "@/lib/costChanges";
import { hostGate } from "@/lib/host";
import type { AskDraft, ExpenseDraft, OutPick, SharerDraft, Transfer } from "@/lib/sharedExpenses";
import { loadContacts } from "@/lib/store/contacts";
import * as store from "@/lib/store/sharedExpenses";

// Expenses of every event that isn't a wedding: the owner only. The rules are
// in src/lib/costChanges.ts, shared with the Android app.

export type Result = { ok: true; id?: string } | { ok: false; error: string };

const STALE = "This changed a moment ago. Reload the page and look again.";

/** Checks the owner, loads the book, runs `work` and refreshes the page. */
async function asOwner(slug: string, work: (c: changes.HostBook) => Promise<changes.Outcome>): Promise<Result> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, error: gate.reason === "not_host" ? "You are not a host of this event." : "Please sign in again." };
  try {
    const c = await changes.hostBook(gate.host);
    if (typeof c === "string") return { ok: false, error: c };
    const r = await work(c);
    if (changes.refused(r)) return { ok: false, error: typeof r === "string" ? r : STALE };
    revalidatePath(`/host/e/${slug}/expenses`);
    return r ?? { ok: true };
  } catch (err) {
    console.error("shared expenses action failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

export async function saveSharedExpenseAction(slug: string, sent: ExpenseDraft): Promise<Result> {
  return asOwner(slug, (c) => changes.saveExpense(c, sent));
}

export async function deleteSharedExpenseAction(slug: string, id: string): Promise<Result> {
  return asOwner(slug, (c) => changes.deleteExpense(c, id));
}

/** Saves who shares the cost. `start` also turns splitting on; `shareOld` shares what is already entered. */
export async function saveSharersAction(slug: string, sent: SharerDraft[], start: boolean, shareOld: boolean): Promise<Result> {
  return asOwner(slug, (c) => changes.saveSharers(c, sent, start, shareOld));
}

export async function stopSplittingAction(slug: string): Promise<Result> {
  return asOwner(slug, (c) => changes.stopSplitting(c));
}

export async function dropOutAction(slug: string, person: string, pick: OutPick, still: string[]): Promise<Result> {
  return asOwner(slug, (c) => changes.takeOut(c, person, pick, still));
}

export async function saveAskAction(slug: string, d: AskDraft): Promise<Result> {
  return asOwner(slug, (c) => changes.saveAsk(c, d));
}

export async function askSentAction(slug: string, person: string): Promise<Result> {
  return asOwner(slug, (c) => changes.askSent(c, person));
}

export async function addAdvanceAction(slug: string, a: { person: string; amount: string; paidOn: string; method: string }): Promise<Result> {
  return asOwner(slug, (c) => changes.addAdvance(c, a));
}

export async function undoAdvanceAction(slug: string, person: string): Promise<Result> {
  return asOwner(slug, (c) => changes.undoAdvance(c, person));
}

export async function settleNowAction(slug: string, settling: boolean): Promise<Result> {
  return asOwner(slug, (c) => changes.settleNow(c, settling));
}

/** Money one family gave another. Only a payment the page is asking for now, so a second tap adds nothing. */
export async function markPaidAction(slug: string, t: Transfer): Promise<Result> {
  return asOwner(slug, (c) => changes.markPaid(c, t));
}

export async function undoPaidAction(slug: string, id: string): Promise<Result> {
  return asOwner(slug, (c) => changes.undoPaid(c, id));
}

/** A friend's "I've paid": it arrived, or not yet. The host can answer for anyone. */
export async function answerClaimAction(slug: string, id: string, arrived: boolean): Promise<Result> {
  return asOwner(slug, (c) => changes.answerClaim(c, id, arrived));
}

/** Where friends pay the host back. */
export async function saveHostUpiAction(slug: string, upi: string): Promise<Result> {
  return asOwner(slug, (c) => changes.saveHostUpi(c, upi));
}

export interface SharerContact {
  id: string;
  name: string;
  mobile: string | null;
  location: string | null;
  count: number | null;
  groupIds: string[];
}

/** The host's own contacts, for Add someone else. */
export async function contactsToShare(slug: string): Promise<{ ok: true; contacts: SharerContact[]; groups: { id: string; name: string }[] } | { ok: false; error: string }> {
  const gate = await hostGate(slug);
  if (!gate.ok || !gate.host.canManage) return { ok: false, error: "Please sign in again." };
  try {
    const { contacts, groups } = await loadContacts(gate.host.client);
    return { ok: true, groups, contacts: contacts.map((c) => ({ id: c.id, name: c.nameEn, mobile: c.mobile, location: c.location, count: c.guestCount, groupIds: c.groupIds })) };
  } catch (err) {
    console.error("contacts not loaded", err);
    return { ok: false, error: "Couldn’t load your contacts. Try again." };
  }
}

/** The host has seen what friends added. Doesn't refresh the page, so New stays until the next visit. */
export async function seenAction(slug: string): Promise<void> {
  const gate = await hostGate(slug);
  if (gate.ok && gate.host.canManage && gate.host.event.kind !== "wedding") await store.updateSettings(gate.host.event.id, { seen_at: new Date().toISOString() });
}
