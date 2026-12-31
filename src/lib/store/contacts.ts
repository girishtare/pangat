import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Contact, ContactGroup, ContactInput, Family } from "../contacts";
import { admin } from "./admin";

// A host's own contacts and groups (migration 0039). Reads go through the host's
// session (row-level security: their own rows only). Writes use the service role,
// so every caller passes the signed-in user's id, which limits each one to them.

const PAGE = 1000; // the API returns at most this many rows at a time

export async function loadContacts(client: SupabaseClient): Promise<{ contacts: Contact[]; groups: ContactGroup[] }> {
  const rows = async () => {
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const all: any[] = [];
    for (;;) {
      const { data, error } = await client
        .from("contacts")
        .select("id, name_en, name_mr, mobile, location, guest_count, emails, contact_group_members(group_id)")
        .order("id")
        .range(all.length, all.length + PAGE - 1);
      if (error) throw new Error(`contacts lookup failed: ${error.message}`);
      all.push(...(data ?? []));
      if ((data ?? []).length < PAGE) return all;
    }
  };
  const [found, g] = await Promise.all([rows(), client.from("contact_groups").select("id, name").order("created_at").order("name")]);
  if (g.error) throw new Error(`contact groups lookup failed: ${g.error.message}`);
  return {
    groups: (g.data ?? []).map((r) => ({ id: r.id as string, name: r.name as string })),
    contacts: found
      .map((r) => ({
        id: r.id,
        nameEn: r.name_en,
        nameMr: r.name_mr,
        mobile: r.mobile,
        location: r.location,
        guestCount: r.guest_count,
        emails: r.emails ?? [],
        groupIds: ((r.contact_group_members ?? []) as { group_id: string }[]).map((m) => m.group_id),
      }))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn)),
  };
}

/** `taken`: the mobile (a contact) or the name (a group) is already in use. `gone`: deleted meanwhile. */
export type Saved = { ok: true; id: string } | { ok: false; reason: "taken" | "gone" };

function saved(what: string, { data, error }: { data: unknown; error: { code?: string; message: string } | null }): Saved {
  if (error?.code === "23505") return { ok: false, reason: "taken" };
  if (error) throw new Error(`saving ${what} failed: ${error.message}`);
  return typeof data === "string" ? { ok: true, id: data } : { ok: false, reason: "gone" };
}

export async function saveContact(userId: string, id: string | null, c: ContactInput): Promise<Saved> {
  return saved(
    "contact",
    await admin().rpc("save_contact", {
      p_owner: userId,
      p_id: id,
      p_name_en: c.nameEn,
      p_name_mr: c.nameMr,
      p_mobile: c.mobile,
      p_location: c.location,
      p_guest_count: c.guestCount,
      p_groups: c.groupIds,
      p_emails: c.emails,
    }),
  );
}

export async function saveContactGroup(userId: string, id: string | null, name: string, contactIds: string[]): Promise<Saved> {
  return saved("contact group", await admin().rpc("save_contact_group", { p_owner: userId, p_id: id, p_name: name, p_contacts: contactIds }));
}

export async function deleteContact(userId: string, id: string): Promise<void> {
  const { error } = await admin().from("contacts").delete().eq("id", id).eq("owner_id", userId);
  if (error) throw new Error(`deleting contact failed: ${error.message}`);
}

/** Its contacts stay. */
export async function deleteContactGroup(userId: string, id: string): Promise<void> {
  const { error } = await admin().from("contact_groups").delete().eq("id", id).eq("owner_id", userId);
  if (error) throw new Error(`deleting contact group failed: ${error.message}`);
}

/** Saves an event's families as contacts, all or none. Returns how many were added. */
export async function copyContacts(userId: string, families: Family[]): Promise<number> {
  const { data, error } = await admin().rpc("copy_contacts", {
    p_owner: userId,
    p_contacts: families.map((f) => ({
      id: randomUUID(),
      name_en: f.nameEn,
      name_mr: f.nameMr,
      mobile: f.mobile,
      location: f.location,
      guest_count: f.softCap,
      emails: f.emails,
      group: f.group,
    })),
  });
  if (error) throw new Error(`copying contacts failed: ${error.message}`);
  return Number(data);
}
