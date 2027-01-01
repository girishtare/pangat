import "server-only";
import { readEmails } from "./emails";
import { hasFriends } from "./friends";
import { checkSheet, MAX_LOCATION, MAX_NOTES, normaliseMobile, parseSide, sameHousehold, type SheetCheck } from "./guestlist";
import type { HostContext } from "./host";
import { SECOND_LANGUAGES } from "./languages";
import { SIDE_IN_TEXT } from "./sides";
import { deleteHousehold, loadHousehold, saveOnBehalf, setPlaceNameMr, updateHousehold, type HouseholdDetail } from "./store/admin";
import { admitWaitingLater } from "./store/group";
import { insertHouseholds, loadHouseholdKeys, saveRepliesIfSame, settleChange, type NewHousehold, type Seen } from "./store/supabase";
import { newShortCode, newToken } from "./token";
import type { FunctionInfo } from "./types";
import { MAX_HEADS, normalise, type Submission } from "./validate";

// A host's changes to the guest list and replies: the one set of rules behind
// the website's forms and the Android app (src/app/api/app). Callers have
// already checked that `host` hosts the event, and refresh their own pages.

export type Done = { ok: boolean; message: string };
export type SaveResult =
  | { ok: true; added: number; skipped: number; codes: { name: string; shortCode: string }[] }
  | { ok: false; error: string; check?: SheetCheck };
/** An import's result, plus a word about the Marathi place when one was saved or held back. */
export type AddResult = SaveResult & { placeNote?: string };

const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
const oneLine = (v: FormDataEntryValue | null) => String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();

/** The household, if this host may see it (their side, or both). */
export async function householdFor(host: HostContext, id: string): Promise<HouseholdDetail | null> {
  const hh = await loadHousehold(host.event.id, id);
  return hh && (!host.side || host.side === hh.side) ? hh : null;
}

/* ---------- Adding ---------- */

export async function checkRows(host: HostContext, text: string) {
  const keys = await loadHouseholdKeys(host.event.id);
  // Events other than weddings have groups instead of sides.
  const groups = host.event.kind === "wedding" ? null : host.event.groups.map((g) => ({ id: g.id, name: g.name.en }));
  const check = checkSheet({ text, functions: host.functions, hostSide: host.side, existing: keys, groups, emails: hasFriends(host.event.kind), onePerson: host.event.inviteFor === "person" });
  return { check, usedCodes: new Set(keys.map((k) => k.shortCode)) };
}

/** Checks the sheet again and, if every row is fine, adds the new households. */
export async function importRows(host: HostContext, text: string): Promise<SaveResult> {
  const { check, usedCodes } = await checkRows(host, text);
  if (check.problem) return { ok: false, error: check.problem, check };
  if (check.counts.error > 0) return { ok: false, error: "Fix the rows marked in red first. Nothing was added.", check };
  if (check.counts.new === 0) return { ok: false, error: "Every household is already in the guest list. Nothing was added.", check };

  const rows: NewHousehold[] = [];
  for (const r of check.rows) {
    if (r.status !== "new" || !r.draft) continue;
    let shortCode = newShortCode();
    while (usedCodes.has(shortCode)) shortCode = newShortCode();
    usedCodes.add(shortCode);
    rows.push({ ...r.draft, token: newToken(), shortCode });
  }

  try {
    await insertHouseholds(host.event.id, rows);
  } catch (err) {
    console.error("saveImport failed", err);
    return { ok: false, error: "Saving failed, so nothing was added. Please try again." };
  }
  // Someone may be waiting with an email that came with these.
  if (rows.some((r) => r.emails?.length)) await admitWaitingLater(host.event.id);
  return {
    ok: true,
    added: rows.length,
    skipped: check.counts.exists,
    codes: rows.map((r) => ({ name: r.nameEn, shortCode: r.shortCode })),
  };
}

/** Add one household. Goes through exactly the same checks as an import. */
export async function addFamily(host: HostContext, formData: FormData): Promise<AddResult> {
  const party = host.event.kind !== "wedding";
  const groupName = party ? (host.event.groups.find((g) => g.id === oneLine(formData.get("group")))?.name.en ?? "") : "";
  // Every family is invited to all the days of a trip.
  const functions = host.event.kind === "trip" ? ["all"] : formData.getAll("functions").map(oneLine).filter(Boolean);
  const header = ["Name", "Marathi name", "Side", "Mobile", "Location", "Functions", "Cap", "Comments / Notes", "Language", "Invite by", "Group", "Email"];
  const row = [
    oneLine(formData.get("name")),
    oneLine(formData.get("nameMr")),
    oneLine(formData.get("side")),
    oneLine(formData.get("mobile")),
    oneLine(formData.get("location")),
    functions.length ? functions.join(", ") : "none",
    host.event.inviteFor === "person" ? "" : oneLine(formData.get("cap")),
    oneLine(formData.get("notes")),
    oneLine(formData.get("lang")) || "both",
    // Events without slips invite on WhatsApp, or by hand ("card") when there is no mobile.
    party
      ? oneLine(formData.get("mobile"))
        ? "whatsapp"
        : "card"
      : formData.getAll("inviteBy").map(String).filter((v) => v === "card" || v === "whatsapp").join(", "),
    groupName,
    oneLine(formData.get("email")),
  ];
  if (!row[0]) return { ok: false, error: party ? "Type a name first." : "Enter the household's name." };
  if (!functions.length) return { ok: false, error: "Tick at least one function." };
  if (!row[9]) return { ok: false, error: "Choose how to send the invitation: card, WhatsApp or both." };
  if (row[9].includes("whatsapp") && !row[3]) return { ok: false, error: "Enter a phone number to invite them on WhatsApp." };
  const result = await importRows(host, `${header.join("\t")}\n${row.join("\t")}`);
  if (!result.ok && result.check?.counts.exists) {
    return {
      ...result,
      error: party
        ? "This family is already on the guest list (same mobile, or same name with no different mobile or location). Nothing was added."
        : "This household is already on the guest list (same mobile, or same name with no different mobile or location, on this side). Nothing was added.",
    };
  }
  // The place in Marathi (owner, 19 Nov): kept per event, keyed by the place as typed
  // (Event settings → Places in Marathi). Only the owner may change that list.
  const place = row[4];
  const placeMr = oneLine(formData.get("locationMr")).slice(0, 80);
  if (result.ok && place && placeMr) {
    if (host.canManage) {
      const before = await setPlaceNameMr(host.event.id, place, placeMr);
      if (before && before !== placeMr) return { ...result, placeNote: `The second-language spelling of ${place} was updated for every household there.` };
    } else if (host.event.placeNamesMr[place] !== placeMr) {
      return { ...result, placeNote: "The place in the second language wasn't saved: only the owner can save a new one." };
    }
  }
  return result;
}

/* ---------- Replies ---------- */

/** With `seen`, nothing is saved if the reply has changed since the host saw it. */
export async function recordAnswers(host: HostContext, hh: HouseholdDetail, answers: Submission["answers"], seen?: Seen): Promise<Done & { changed?: true }> {
  const invited: FunctionInfo[] = host.functions.filter((f) => hh.functionIds.includes(f.id));
  const result = normalise(answers, invited, host.event.inviteFor === "person");
  if (!result.ok) {
    if (seen && (result.error === "missing_function" || result.error === "unknown_function")) return { ok: false, changed: true, message: "What they’re invited to has changed since you opened this. Nothing was saved: go back and open it again." };
    const message =
      result.error === "one_person"
        ? "Each invitation is for one person, so a yes counts one. Add a partner as a separate guest."
        : result.error === "heads_required"
        ? "For a function they are coming to, enter at least 1 person."
        : result.error === "veg_exceeds_heads"
          ? "Vegetarian can't be more than the number of people."
          : "Answer every function they are invited to.";
    return { ok: false, message };
  }
  if (!seen) await saveOnBehalf(hh.id, result.answers, host.userId);
  else if (!(await saveRepliesIfSame(hh.id, result.answers, seen, { source: "on_behalf", updated_by: host.userId }))) return { ok: false, changed: true, message: "Their reply has changed since you opened it. Nothing was saved." };
  if (hh.saidBefore) await settleChange(hh.id);
  return { ok: true, message: "Reply saved. What you changed is marked as entered by a host." };
}

/* ---------- Details ---------- */

export async function saveDetails(host: HostContext, hh: HouseholdDetail, fd: FormData): Promise<Done> {
  const nameEn = text(fd.get("nameEn"));
  const nameMr = text(fd.get("nameMr")) || null;
  if (!nameEn || nameEn.length > 120) return { ok: false, message: "Enter the household's name (up to 120 characters)." };
  if (nameMr && nameMr.length > 120) return { ok: false, message: "The name in the second language is too long." };

  const party = host.event.kind !== "wedding";
  const side = party ? null : (host.side ?? parseSide(text(fd.get("side"))));
  if (!party && !side) return { ok: false, message: "Choose bride or groom." };
  // The form of a get-together or trip has no group field: leave the group as it is (undefined), don't clear it.
  const groupId = party && fd.has("group") ? (host.event.groups.find((g) => g.id === text(fd.get("group")))?.id ?? null) : undefined;

  const mob = normaliseMobile(text(fd.get("mobile")));
  if (!mob.ok) return { ok: false, message: "That mobile number doesn't look right." };

  const read = readEmails(fd.get("email"));
  if (!read.ok) return { ok: false, message: read.error };
  const emails = hasFriends(host.event.kind) && fd.has("email") ? read.value : undefined;

  const location = text(fd.get("location")) || null;
  if (location && location.length > MAX_LOCATION) return { ok: false, message: `Keep the location short (up to ${MAX_LOCATION} characters), e.g. "Borivali, Mumbai".` };
  const notes = text(fd.get("notes")) || null;
  if (notes && notes.length > MAX_NOTES) return { ok: false, message: `Comments / Notes can be up to ${MAX_NOTES} characters.` };

  const langRaw = text(fd.get("lang"));
  const slipLang = langRaw === "en" || langRaw === "mr" || langRaw === "both" ? langRaw : null;
  if (!slipLang) return { ok: false, message: "Choose a language." };
  // Events without slips invite on WhatsApp, or by hand when there is no mobile.
  const by = party ? [mob.value ? "whatsapp" : "card"] : fd.getAll("inviteBy").map(String);
  const inviteBy = { card: by.includes("card"), wa: by.includes("whatsapp") };
  if (!inviteBy.card && !inviteBy.wa) return { ok: false, message: "Choose how to send the invitation: card, WhatsApp or both." };
  if (inviteBy.wa && !text(fd.get("mobile"))) return { ok: false, message: "Enter a phone number to invite them on WhatsApp." };

  // Only the person invited: no count is asked, and one typed earlier is kept.
  const capRaw = host.event.inviteFor === "person" ? String(hh.softCap ?? "") : text(fd.get("cap"));
  const cap = capRaw === "" ? null : Number(capRaw);
  if (cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > MAX_HEADS)) return { ok: false, message: `Guest Count must be from 1 to ${MAX_HEADS}, or blank.` };

  const valid = new Set(host.functions.map((f) => f.id));
  const functionIds = host.event.kind === "trip" ? [...valid] : fd.getAll("functions").map(String).filter((f) => valid.has(f));
  const replied = hh.responses.map((r) => r.functionId);
  for (const f of replied) if (!functionIds.includes(f)) functionIds.push(f); // can't uninvite after a reply
  if (functionIds.length === 0) return { ok: false, message: "Tick at least one function." };

  const others = (await loadHouseholdKeys(host.event.id)).filter((k) => k.id !== hh.id);
  if (others.some((o) => sameHousehold(o, { side, nameEn, mobile: mob.value, location }))) {
    return { ok: false, message: party ? "Another family has that name. Add a different mobile or location to tell them apart." : "Another household on this side has that name. Add a different mobile or location to tell them apart." };
  }
  const sameMobile = mob.value ? others.find((o) => o.mobile === mob.value) : undefined;
  if (sameMobile && sameMobile.side === side) return { ok: false, message: party ? "Another family already has that mobile." : "Another household on this side already has that mobile." };

  const taken = emails?.map((e) => ({ e, by: others.find((o) => o.emails?.includes(e)) })).find((x) => x.by);
  if (taken) return { ok: false, message: `${taken.e} is already saved for ${taken.by!.nameEn}.` };

  await updateHousehold(host.event.id, hh.id, { side, groupId, nameEn, nameMr, mobile: mob.value, softCap: cap, location, notes, slipLang, inviteBy, emails }, functionIds);
  // Someone may be waiting with the email just saved.
  if (emails?.length) await admitWaitingLater(host.event.id);

  // The place in Marathi (owner, 19 Nov): kept per event, keyed by the place as typed; owner only.
  let placeNote = "";
  const placeMr = text(fd.get("locationMr")).slice(0, 80);
  if (location && placeMr && host.event.placeNamesMr[location] !== placeMr) {
    if (host.canManage) {
      const before = await setPlaceNameMr(host.event.id, location, placeMr);
      if (before) placeNote = ` ${SECOND_LANGUAGES[host.event.secondLang ?? "mr"].name} for ${location} updated for every household there.`;
    } else placeNote = " The place in the second language wasn't saved: only the owner can save a new one.";
  }
  return { ok: true, message: (sameMobile?.side ? `Saved. Note: this mobile is also on the ${SIDE_IN_TEXT[sameMobile.side]}.` : "Saved.") + placeNote };
}

export async function removeFamily(host: HostContext, hh: HouseholdDetail): Promise<Done> {
  if (hh.responses.length > 0) return { ok: false, message: "This household has replied, so it can't be deleted. Mark them as not coming instead." };
  await deleteHousehold(host.event.id, hh.id);
  return { ok: true, message: "Deleted." };
}
