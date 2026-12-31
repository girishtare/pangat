"use server";

import { revalidatePath } from "next/cache";
import { readEmails } from "@/lib/emails";
import { hasFriends } from "@/lib/friends";
import { hostGate, type HostContext } from "@/lib/host";
import { publicBaseUrl } from "@/lib/site";
import { listMembers, putOut } from "@/lib/store/friends";
import { admitWaiting, closeGroupLink, confirmWaiting, listWaiting, replaceGroupLink, saveFamilyEmails, tellThemTheyAreIn, turnDown } from "@/lib/store/group";
import { loadHouseholdKeys } from "@/lib/store/supabase";
import { newShortCode, newToken } from "@/lib/token";

// The group link, who signed in from it, and guests' emails: the event's owner only.

export type Answer = { ok: true; message: string } | { ok: false; error: string };

async function asOwner(slug: string, work: (host: HostContext) => Promise<Answer>): Promise<Answer> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, error: "Please sign in again." };
  if (!gate.host.canManage || !hasFriends(gate.host.event.kind)) return { ok: false, error: "Only the event’s owner can change this." };
  try {
    return await work(gate.host);
  } catch (err) {
    console.error("group link action failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  } finally {
    // Also after a failure part of the way through several people.
    revalidatePath("/host", "layout");
    revalidatePath(`/e/${slug}`, "layout");
  }
}

export async function newLinkAction(slug: string): Promise<Answer> {
  return asOwner(slug, async (host) => {
    await replaceGroupLink(host.event.id);
    return { ok: true, message: "New link ready. The old one no longer works, so send this one to the group." };
  });
}

export async function closeLinkAction(slug: string): Promise<Answer> {
  return asOwner(slug, async (host) => {
    await closeGroupLink(host.event.id);
    return { ok: true, message: "" };
  });
}

const and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);

/** Who people are: a family's id each, or "new" for a new guest. */
export async function confirmAction(slug: string, picks: { id: string; to: string }[]): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const { event } = host;
    const [waiting, keys, base] = await Promise.all([listWaiting(event.id), loadHouseholdKeys(event.id), publicBaseUrl()]);
    const codes = new Set(keys.map((k) => k.shortCode));
    const done: string[] = [];
    const full: string[] = [];
    let unsent = 0;
    for (const pick of picks) {
      const w = waiting.find((x) => x.id === pick.id);
      if (!w) continue;
      let family = keys.find((k) => k.id === pick.to)?.nameEn;
      let to: Parameters<typeof confirmWaiting>[2];
      if (pick.to === "new") {
        let shortCode = newShortCode();
        while (codes.has(shortCode)) shortCode = newShortCode();
        codes.add(shortCode);
        family = w.name;
        to = {
          row: {
            side: null,
            nameEn: w.name,
            nameMr: null,
            mobile: null,
            softCap: null,
            location: null,
            notes: null,
            functionIds: host.functions.map((f) => f.id),
            token: newToken(),
            shortCode,
            inviteBy: { card: true, wa: false },
          },
        };
      } else if (family) to = { householdId: pick.to };
      else return { ok: false, error: "That family is no longer on your list." };
      const r = await confirmWaiting(event.id, w.id, to);
      if (r === "full") full.push(family);
      if (r !== "in") continue;
      done.push(w.name);
      if ((await tellThemTheyAreIn({ slug: event.slug, name: event.name.en }, w, family, base)) !== "sent") unsent++;
    }
    const isIn = !done.length
      ? ""
      : `${and(done)} ${done.length > 1 ? "are in. Their emails are" : "is in. Their email is"} saved for next time.${unsent ? ` Tell ${done.length > 1 ? "them" : done[0]}, as the email didn’t go.` : ""}`;
    if (full.length) return { ok: false, error: `${isIn ? `${isIn} ` : ""}Two people are already in for ${and(full)}. Remove one first.` };
    return isIn ? { ok: true, message: isIn } : { ok: false, error: "That was already answered." };
  });
}

export async function turnDownAction(slug: string, id: string): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const w = (await listWaiting(host.event.id)).find((x) => x.id === id);
    if (!w || !(await turnDown(host.event.id, id))) return { ok: false, error: "That was already answered." };
    return { ok: true, message: `${w.name} was turned down.` };
  });
}

export async function removeJoinedAction(slug: string, memberId: string): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const m = (await listMembers(host.event.id)).find((x) => x.id === memberId && x.status === "in");
    if (!m || !(await putOut(host.event.id, m.id, "in"))) return { ok: false, error: "They were already removed." };
    return { ok: true, message: `${m.name} is out, and their email is removed from ${m.householdName}.` };
  });
}

/** Guests' emails: the boxes that changed, by family id. */
export async function saveEmailsAction(slug: string, boxes: { id: string; value: string }[]): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const families = await loadHouseholdKeys(host.event.id);
    const changes: { id: string; emails: string[] }[] = [];
    for (const b of boxes) {
      const f = families.find((k) => k.id === b.id);
      if (!f) return { ok: false, error: "One of these families is no longer on your list. Open this page again." };
      const read = readEmails(b.value, f.nameEn);
      if (!read.ok) return read;
      changes.push({ id: f.id, emails: read.value });
    }
    const by = new Map<string, string>();
    for (const f of families) {
      for (const e of changes.find((c) => c.id === f.id)?.emails ?? f.emails) {
        if (by.has(e)) return { ok: false, error: `${e} is on both ${by.get(e)} and ${f.nameEn}. Keep it on one.` };
        by.set(e, f.nameEn);
      }
    }
    await saveFamilyEmails(host.event.id, changes);
    const names = await admitWaiting(host.event.id, await publicBaseUrl());
    return { ok: true, message: `Emails saved.${names.length ? ` ${and(names)} ${names.length > 1 ? "were" : "was"} waiting and can come in now.` : ""}` };
  });
}
