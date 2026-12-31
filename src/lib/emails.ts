// The emails a host saves for a family or a contact, so whoever signs in with
// one goes straight in. Two at most: two people of a family can sign in.

export const MAX_EMAILS = 2;
const LOOKS_RIGHT = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** "a@x.com, b@x.com" as typed. `name`: whose they are, for the message. */
export function readEmails(raw: unknown, name?: string): { ok: true; value: string[] } | { ok: false; error: string } {
  const value = [...new Set(String(raw ?? "").toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  if (value.some((e) => e.length > 254 || !LOOKS_RIGHT.test(e))) return { ok: false, error: name ? `Check ${name}’s email address.` : "That email address doesn't look right." };
  if (value.length > MAX_EMAILS) return { ok: false, error: name ? `Save two email addresses at most for ${name}.` : "Save two email addresses at most." };
  return { ok: true, value };
}
