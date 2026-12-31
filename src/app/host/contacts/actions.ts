"use server";

import { revalidatePath } from "next/cache";
import { many, MAX_CONTACTS, MAX_CONTACT_GROUPS, planCopy, readContact, readGroupName, type Family } from "@/lib/contacts";
import { listMyEvents, signedInUser, type SignedIn } from "@/lib/host";
import { KIND_NAME } from "@/lib/newEvent";
import { copyContacts, deleteContact, deleteContactGroup, loadContacts, saveContact, saveContactGroup } from "@/lib/store/contacts";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isId) : []);

/** Runs `work` as the signed-in host; a failure comes back as a message, with what was typed still on screen. */
async function asHost<T>(work: (who: Extract<SignedIn, { ok: true }>) => Promise<Result<T>>): Promise<Result<T>> {
  const who = await signedInUser();
  if (!who.ok) return { ok: false, error: who.reason === "demo" ? "Contacts can't be changed in demo mode." : "Please sign in again." };
  try {
    return await work(who);
  } catch (err) {
    console.error("contacts action failed", err);
    return { ok: false, error: "That didn't work, so nothing was saved. Please try again." };
  }
}

export async function saveContactAction(id: string | null, formData: FormData): Promise<Result<{ name: string }>> {
  return asHost<{ name: string }>(async (who) => {
    const read = readContact({
      name: formData.get("name"),
      nameMr: formData.get("nameMr"),
      mobile: formData.get("mobile"),
      location: formData.get("location"),
      count: formData.get("count"),
      emails: formData.get("email"),
      groupIds: ids(formData.getAll("groups")),
    });
    if (!read.ok) return read;
    if (id !== null && !isId(id)) return { ok: false, error: "This contact no longer exists." };
    const { contacts } = await loadContacts(who.client);
    const same = read.value.mobile ? contacts.find((c) => c.id !== id && c.mobile === read.value.mobile) : undefined;
    if (same) return { ok: false, error: `${same.nameEn} already has this mobile.` };
    if (!id && contacts.length >= MAX_CONTACTS) return { ok: false, error: `You can save ${many(MAX_CONTACTS, "contact", "contacts")} at most.` };
    const r = await saveContact(who.userId, id, read.value);
    if (!r.ok) return { ok: false, error: r.reason === "taken" ? "Another contact already has this mobile." : "This contact was deleted meanwhile." };
    revalidatePath("/host/contacts");
    return { ok: true, name: read.value.nameEn };
  });
}

export async function deleteContactAction(id: string): Promise<Result> {
  return asHost(async (who) => {
    if (isId(id)) await deleteContact(who.userId, id);
    revalidatePath("/host/contacts");
    return { ok: true };
  });
}

/** Saves a group and who is in it. Also "+ New group" on the contact form (nobody in it yet). */
export async function saveGroupAction(id: string | null, name: string, contactIds: string[]): Promise<Result<{ group: { id: string; name: string } }>> {
  return asHost<{ group: { id: string; name: string } }>(async (who) => {
    if (id !== null && !isId(id)) return { ok: false, error: "This group no longer exists." };
    const { groups } = await loadContacts(who.client);
    const read = readGroupName(name, groups, id);
    if (!read.ok) return read;
    const r = await saveContactGroup(who.userId, id, read.name, ids(contactIds));
    if (!r.ok) return { ok: false, error: r.reason === "taken" ? `${read.name} is already one of your groups.` : "This group was deleted meanwhile." };
    revalidatePath("/host/contacts");
    return { ok: true, group: { id: r.id, name: read.name } };
  });
}

export async function deleteGroupAction(id: string): Promise<Result> {
  return asHost(async (who) => {
    if (isId(id)) await deleteContactGroup(who.userId, id);
    revalidatePath("/host/contacts");
    return { ok: true };
  });
}

/* ---------- Copy from an event ---------- */

export interface CopyEvent {
  slug: string;
  name: string;
  /** "Birthday · 24 families" */
  line: string;
  /** "Family 9, Friends 7"; empty when it has none. */
  groups: string;
  fresh: number;
  saved: number;
  repeated: number;
}

type Host = Extract<SignedIn, { ok: true }>;

/** The families of an event as this host may see them (a one-side co-owner: their side). */
async function familiesOf(who: Host, slug: string): Promise<Family[]> {
  const all: Family[] = [];
  for (;;) {
    const { data, error } = await who.client
      .from("households")
      .select("id, name_en, name_mr, mobile, location, soft_cap, emails, event_groups(name_en), events!inner(slug)")
      .eq("events.slug", slug)
      .order("id")
      .range(all.length, all.length + 999);
    if (error) throw new Error(`families lookup failed: ${error.message}`);
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const rows = (data ?? []) as any[];
    all.push(
      ...rows.map((r) => ({
        nameEn: r.name_en,
        nameMr: r.name_mr || null,
        mobile: r.mobile,
        location: r.location || null,
        softCap: r.soft_cap,
        emails: r.emails ?? [],
        group: r.event_groups?.name_en ?? null,
      })),
    );
    if (rows.length < 1000) return all;
  }
}

/** The host's events and what copying each would add. Writes nothing. */
export async function copyOptions(): Promise<Result<{ events: CopyEvent[] }>> {
  return asHost<{ events: CopyEvent[] }>(async (who) => {
    const [events, { contacts }] = await Promise.all([listMyEvents(who.client), loadContacts(who.client)]);
    const options = await Promise.all(
      events.map(async (e) => {
        const families = await familiesOf(who, e.slug);
        const plan = planCopy(families, contacts);
        const names = [...new Set(families.map((f) => f.group).filter((g): g is string => !!g))];
        return {
          slug: e.slug,
          name: e.name.en,
          line: `${KIND_NAME[e.kind] ?? "Event"} · ${many(families.length, "family", "families")}`,
          groups: names.map((g) => `${g} ${families.filter((f) => f.group === g).length}`).join(", "),
          fresh: plan.fresh.length,
          saved: plan.saved,
          repeated: plan.repeated,
        };
      }),
    );
    return { ok: true, events: options.filter((o) => o.fresh + o.saved > 0) };
  });
}

export async function copyFromEvent(slug: string, withGroups: boolean): Promise<Result<{ added: number }>> {
  return asHost<{ added: number }>(async (who) => {
    const [families, { contacts, groups }] = await Promise.all([familiesOf(who, String(slug)), loadContacts(who.client)]);
    const fresh = planCopy(families, contacts).fresh.map((f) => (withGroups ? f : { ...f, group: null }));
    if (contacts.length + fresh.length > MAX_CONTACTS) return { ok: false, error: `You can save ${many(MAX_CONTACTS, "contact", "contacts")} at most.` };
    const names = new Set([...groups.map((g) => g.name), ...fresh.flatMap((f) => (f.group ? [f.group] : []))].map((g) => g.toLowerCase()));
    if (names.size > MAX_CONTACT_GROUPS) return { ok: false, error: `You can have ${MAX_CONTACT_GROUPS} groups at most. Copy without the groups.` };
    const added = fresh.length ? await copyContacts(who.userId, fresh) : 0;
    revalidatePath("/host/contacts");
    return { ok: true, added };
  });
}
