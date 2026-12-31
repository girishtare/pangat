import { readEmails } from "./emails";
import { MAX_LOCATION, normaliseMobile, sameHousehold } from "./guestlist";

// Guests' details: every family's mobile, location and emails on one page
// (owner, 31 Dec). The same checks as the family's own page, over the whole list.

/** What was typed for a family; what is left out stays as it is. */
export interface DetailBox {
  id: string;
  mobile?: string;
  location?: string;
  emails?: string;
}

export interface DetailFamily {
  id: string;
  side: null | "bride" | "groom";
  nameEn: string;
  mobile: string | null;
  location: string | null;
  emails: string[];
}

export interface DetailChange {
  id: string;
  mobile?: string | null;
  location?: string | null;
  emails?: string[];
}

type Read = { ok: true; value: DetailChange[] } | { ok: false; error: string };
const no = (error: string): Read => ({ ok: false, error });

export function readDetails(boxes: DetailBox[], families: DetailFamily[]): Read {
  const changes: DetailChange[] = [];
  for (const b of boxes) {
    const f = families.find((x) => x.id === b.id);
    if (!f) return no("One of these families is no longer on your list. Open this page again.");
    const c: DetailChange = { id: f.id };
    if (b.mobile !== undefined) {
      const m = normaliseMobile(String(b.mobile));
      if (!m.ok) return no(`Check ${f.nameEn}’s mobile number.`);
      c.mobile = m.value;
    }
    if (b.location !== undefined) {
      c.location = String(b.location).replace(/\s+/g, " ").trim() || null;
      if (c.location && c.location.length > MAX_LOCATION) return no(`Keep ${f.nameEn}’s location short (up to ${MAX_LOCATION} characters), e.g. “Borivali, Mumbai”.`);
    }
    if (b.emails !== undefined) {
      const e = readEmails(b.emails, f.nameEn);
      if (!e.ok) return e;
      c.emails = e.value;
    }
    changes.push(c);
  }

  // The list as it will be, so two families can swap a number in one go.
  const after = families.map((f) => ({ ...f, ...changes.find((c) => c.id === f.id) }));
  const owner = new Map<string, string>();
  for (const f of after) {
    for (const e of f.emails) {
      if (owner.has(e)) return no(`${e} is on both ${owner.get(e)} and ${f.nameEn}. Keep it on one.`);
      owner.set(e, f.nameEn);
    }
  }
  // Only what was changed: an older clash elsewhere mustn't block this save.
  for (const c of changes) {
    const me = after.find((f) => f.id === c.id)!;
    const others = after.filter((f) => f.id !== c.id);
    const twin = c.mobile && others.find((o) => o.side === me.side && o.mobile === c.mobile);
    if (twin) return no(`${me.nameEn} and ${twin.nameEn} have the same mobile. Keep it on one.`);
    if ((c.mobile !== undefined || c.location !== undefined) && others.some((o) => sameHousehold(o, me))) return no(`Two families are called ${me.nameEn}. Keep a different mobile or location to tell them apart.`);
  }
  return { ok: true, value: changes };
}
