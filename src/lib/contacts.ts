import { readEmails } from "./emails";
import { MAX_CAP, MAX_LOCATION, normaliseMobile, sameHousehold, type ExistingHousehold } from "./guestlist";

// A host's own contacts and groups (owner, 31 Dec): kept across events, private
// to them. Adding one to an event makes a copy, so nothing here changes an event.
// Pure logic, shared by the pages and the server.

export const MAX_CONTACTS = 2000;
export const MAX_CONTACT_GROUPS = 40;
export const MAX_GROUP_NAME = 60;
/** At most this many at a time, like an Excel import. */
export const MAX_ADD = 1000;

export interface ContactGroup {
  id: string;
  name: string;
}

export interface Contact {
  id: string;
  nameEn: string;
  /** In Marathi or Hindi. */
  nameMr: string | null;
  mobile: string | null;
  location: string | null;
  /** Fills in Guest Count when they are invited. */
  guestCount: number | null;
  emails: string[];
  groupIds: string[];
}

export type ContactInput = Omit<Contact, "id">;

const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

export const many = (n: number, one: string, more: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : more}`;

/** What was typed about a contact, checked. */
export function readContact(raw: {
  name: unknown;
  nameMr: unknown;
  mobile: unknown;
  location: unknown;
  count: unknown;
  emails: unknown;
  groupIds: string[];
}): { ok: true; value: ContactInput } | { ok: false; error: string } {
  const nameEn = oneLine(raw.name);
  if (!nameEn) return { ok: false, error: "Type a name." };
  if (nameEn.length > 120) return { ok: false, error: "The name is longer than 120 characters." };
  const nameMr = oneLine(raw.nameMr) || null;
  if (nameMr && nameMr.length > 120) return { ok: false, error: "The Marathi or Hindi name is longer than 120 characters." };
  const mobile = normaliseMobile(String(raw.mobile ?? ""));
  if (!mobile.ok) return { ok: false, error: "That mobile doesn't look right. Check the country code and the number of digits." };
  const location = oneLine(raw.location) || null;
  if (location && location.length > MAX_LOCATION) return { ok: false, error: `The location is longer than ${MAX_LOCATION} characters.` };
  const countRaw = oneLine(raw.count);
  const guestCount = countRaw ? Number(countRaw) : null;
  if (guestCount !== null && (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > MAX_CAP)) {
    return { ok: false, error: `The usual guest count should be a whole number from 1 to ${MAX_CAP}.` };
  }
  const emails = readEmails(raw.emails);
  if (!emails.ok) return emails;
  return { ok: true, value: { nameEn, nameMr, mobile: mobile.value, location, guestCount, emails: emails.value, groupIds: [...new Set(raw.groupIds)] } };
}

/** A group's name, checked against the host's other groups (`id`: the group being edited). */
export function readGroupName(raw: unknown, groups: ContactGroup[], id: string | null): { ok: true; name: string } | { ok: false; error: string } {
  const name = oneLine(raw);
  if (!name) return { ok: false, error: "Type a name for the group." };
  if (name.length > MAX_GROUP_NAME) return { ok: false, error: `The group's name is longer than ${MAX_GROUP_NAME} characters.` };
  const same = groups.find((g) => g.id !== id && g.name.toLowerCase() === name.toLowerCase());
  if (same) return { ok: false, error: `${same.name} is already one of your groups.` };
  if (!id && groups.length >= MAX_CONTACT_GROUPS) return { ok: false, error: `You can have ${MAX_CONTACT_GROUPS} groups at most.` };
  return { ok: true, name };
}

/** Name (either language), location, or three or more digits of the mobile. */
export function matchesSearch(c: Contact, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const lower = q.toLowerCase();
  const digits = q.replace(/\D/g, "");
  return (
    c.nameEn.toLowerCase().includes(lower) ||
    (c.nameMr ?? "").includes(q) ||
    (c.location ?? "").toLowerCase().includes(lower) ||
    (digits.length > 2 && (c.mobile ?? "").includes(digits))
  );
}

/** "" = in none of the groups. */
export const inGroup = (c: Pick<Contact, "groupIds">, groupId: string) => (groupId ? c.groupIds.includes(groupId) : c.groupIds.length === 0);

/**
 * Is this person among these families? The same mobile, or the same name with
 * no different mobile or location. Sides don't count: someone on either side of
 * a wedding is already on its list.
 */
export function isAmong(person: { nameEn: string; mobile: string | null; location: string | null }, families: Omit<ExistingHousehold, "side">[]): boolean {
  return families.some((f) => (!!person.mobile && f.mobile === person.mobile) || sameHousehold({ ...person, side: null }, { ...f, side: null }));
}

export interface Family {
  nameEn: string;
  nameMr: string | null;
  mobile: string | null;
  location: string | null;
  softCap: number | null;
  emails: string[];
  group: string | null;
}

/** Copy from an event: which of its families are new. A mobile two of them share is copied once. */
export function planCopy(families: Family[], contacts: Contact[]): { fresh: Family[]; saved: number; repeated: number } {
  const fresh: Family[] = [];
  const mobiles = new Set<string>();
  let saved = 0;
  let repeated = 0;
  for (const f of families) {
    if (isAmong(f, contacts)) saved++;
    else if (f.mobile && mobiles.has(f.mobile)) repeated++;
    else {
      if (f.mobile) mobiles.add(f.mobile);
      fresh.push(f);
    }
  }
  return { fresh, saved, repeated };
}

/** Ticking a whole group ticks who is in it; unticking leaves those still in another ticked group. */
export function toggleGroup(
  people: { id: string; groupIds: string[]; there: boolean }[],
  state: { groups: string[]; ticked: string[] },
  groupId: string,
): { groups: string[]; ticked: string[] } {
  const members = people.filter((p) => !p.there && inGroup(p, groupId));
  if (!state.groups.includes(groupId)) {
    return { groups: [...state.groups, groupId], ticked: [...new Set([...state.ticked, ...members.map((p) => p.id)])] };
  }
  const groups = state.groups.filter((g) => g !== groupId);
  const drop = new Set(members.filter((p) => !groups.some((g) => inGroup(p, g))).map((p) => p.id));
  return { groups, ticked: state.ticked.filter((id) => !drop.has(id)) };
}
