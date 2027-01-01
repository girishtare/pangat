"use server";

import { revalidatePath } from "next/cache";
import { isAmong, many, MAX_ADD } from "@/lib/contacts";
import { hasFriends } from "@/lib/friends";
import { entryWords } from "@/lib/inviteFor";
import { hostGate, type HostContext } from "@/lib/host";
import { otherSide, SIDE_IN_TEXT } from "@/lib/sides";
import { loadContacts } from "@/lib/store/contacts";
import { admitWaitingLater } from "@/lib/store/group";
import { insertHouseholds, loadHouseholdKeys, type NewHousehold } from "@/lib/store/supabase";
import { newShortCode, newToken } from "@/lib/token";
import type { Side } from "@/lib/types";

/** A contact as Add from contacts lists it. */
export interface PickContact {
  id: string;
  name: string;
  nameMr: string | null;
  hasMobile: boolean;
  location: string | null;
  count: number | null;
  groupIds: string[];
  /** Already on this event's guest list. */
  there: boolean;
}

export type PickList = { ok: true; contacts: PickContact[]; groups: { id: string; name: string }[] } | { ok: false; error: string };
export type AddContactsResult = { ok: true; added: number; note: string | null } | { ok: false; error: string };

async function signedInHost(slug: string): Promise<{ host: HostContext } | { error: string }> {
  const gate = await hostGate(slug);
  if (gate.ok) return { host: gate.host };
  if (gate.reason === "demo") return { error: "The guest list can't be changed in demo mode." };
  if (gate.reason === "not_host") return { error: "You are not a host of this event." };
  return { error: "Please sign in again." };
}

/** The families this host can see: a one-side co-owner isn't told who is on the other side. */
const visible = <T extends { side: Side | null }>(host: HostContext, keys: T[]) => (host.side ? keys.filter((k) => k.side === host.side) : keys);

/** The signed-in host's own contacts, marked with who is on this event's list already. Writes nothing. */
export async function contactsForEvent(slug: string): Promise<PickList> {
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  try {
    const [{ contacts, groups }, keys] = await Promise.all([loadContacts(who.host.client), loadHouseholdKeys(who.host.event.id)]);
    const listed = visible(who.host, keys);
    return {
      ok: true,
      groups,
      contacts: contacts.map((c) => ({
        id: c.id,
        name: c.nameEn,
        nameMr: c.nameMr,
        hasMobile: !!c.mobile,
        location: c.location,
        count: c.guestCount,
        groupIds: c.groupIds,
        there: isAmong(c, listed),
      })),
    };
  } catch (err) {
    console.error("contactsForEvent failed", err);
    return { ok: false, error: "Couldn't load your contacts. Close this and try again." };
  }
}

/** Copies contacts into the event, each with its own link and code. Nothing is sent. */
export async function addFromContacts(
  slug: string,
  input: { contactIds: string[]; groupId: string | null; side: string | null; functionIds: string[] },
): Promise<AddContactsResult> {
  const who = await signedInHost(slug);
  if ("error" in who) return { ok: false, error: who.error };
  const { host } = who;
  const wedding = host.event.kind === "wedding";

  const wanted = new Set(Array.isArray(input.contactIds) ? input.contactIds : []);
  if (wanted.size === 0) return { ok: false, error: "Tick at least one contact." };
  if (wanted.size > MAX_ADD) return { ok: false, error: `Add at most ${many(MAX_ADD, ...entryWords(host.event.inviteFor === "person"))} at a time.` };
  const functionIds = host.functions.map((f) => f.id).filter((id) => host.event.kind === "trip" || (Array.isArray(input.functionIds) && input.functionIds.includes(id)));
  if (functionIds.length === 0) return { ok: false, error: "Tick at least one function." };
  const side = !wedding ? null : (host.side ?? (input.side === "bride" || input.side === "groom" ? input.side : null));
  if (wedding && !side) return { ok: false, error: "Choose the bride's side or the groom's side." };
  const groupId = wedding ? null : input.groupId || null;
  if (groupId && !host.event.groups.some((g) => g.id === groupId)) return { ok: false, error: "That group isn't one of this event's any more. Choose another." };

  try {
    const [{ contacts }, keys] = await Promise.all([loadContacts(host.client), loadHouseholdKeys(host.event.id)]);
    const listed = visible(host, keys);
    const codes = new Set(keys.map((k) => k.shortCode));
    const fresh = contacts.filter((c) => wanted.has(c.id) && !isAmong(c, listed));
    if (fresh.length === 0) return { ok: false, error: "They are all on the guest list already. Nothing was added." };
    // An email already on this list stays with that family.
    const taken = new Set(keys.flatMap((k) => k.emails ?? []));
    const free = (emails: string[]) => (hasFriends(host.event.kind) ? emails.filter((e) => !taken.has(e) && !!taken.add(e)) : []);
    const rows: NewHousehold[] = fresh.map((c) => {
      let shortCode = newShortCode();
      while (codes.has(shortCode)) shortCode = newShortCode();
      codes.add(shortCode);
      return {
        side,
        groupId,
        nameEn: c.nameEn,
        nameMr: host.event.secondLang ? c.nameMr : null,
        mobile: c.mobile,
        softCap: host.event.inviteFor === "person" ? null : c.guestCount,
        location: c.location,
        emails: free(c.emails),
        notes: null,
        functionIds,
        token: newToken(),
        shortCode,
        // As adding one by hand does: a wedding family gets a card, others WhatsApp when there is a mobile.
        inviteBy: wedding ? { card: true, wa: false } : { card: !c.mobile, wa: !!c.mobile },
      };
    });
    await insertHouseholds(host.event.id, rows);
    if (rows.some((r) => r.emails?.length)) await admitWaitingLater(host.event.id);
    revalidatePath("/host", "layout");

    // The other side's list is hidden from a one-side co-owner, but a clash would be counted twice.
    const hidden = new Set(host.side ? keys.filter((k) => k.side !== host.side && k.mobile).map((k) => k.mobile) : []);
    const twice = fresh.filter((c) => c.mobile && hidden.has(c.mobile)).map((c) => c.nameEn);
    const note = twice.length && host.side ? `Also on the ${SIDE_IN_TEXT[otherSide(host.side)]} by mobile, so may be counted twice: ${twice.join(", ")}.` : null;
    return { ok: true, added: rows.length, note };
  } catch (err) {
    console.error("addFromContacts failed", err);
    return { ok: false, error: "Saving failed, so nothing was added. Please try again." };
  }
}
