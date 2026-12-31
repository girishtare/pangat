"use server";

import { revalidatePath } from "next/cache";
import { hasFriends, letInEmail, type FriendAccess } from "@/lib/friends";
import { hostGate, type HostContext } from "@/lib/host";
import { sendCardMail } from "@/lib/mail";
import { publicBaseUrl } from "@/lib/site";
import { letIn, listMembers, putOut, saveAccess } from "@/lib/store/friends";

// What guests can see, and who has signed in: the event's owner only.

export type Answer = { ok: true; message: string } | { ok: false; error: string };

async function asOwner(slug: string, work: (host: HostContext) => Promise<Answer>): Promise<Answer> {
  const gate = await hostGate(slug);
  if (!gate.ok) return { ok: false, error: "Please sign in again." };
  if (!gate.host.canManage || !hasFriends(gate.host.event.kind)) return { ok: false, error: "Only the event’s owner can change this." };
  try {
    const r = await work(gate.host);
    revalidatePath(`/host/e/${slug}/settings`);
    revalidatePath(`/e/${slug}`, "layout");
    return r;
  } catch (err) {
    console.error("friends' settings failed", err);
    return { ok: false, error: "That didn’t save. Check your connection and try again." };
  }
}

export async function saveAccessAction(slug: string, a: FriendAccess): Promise<Answer> {
  return asOwner(slug, async (host) => {
    await saveAccess(host.event.id, { signIn: a.signIn === true, list: a.list === true, costs: a.costs === true, add: a.add === true });
    return { ok: true, message: "Saved." };
  });
}

const GONE: Answer = { ok: false, error: "That was already answered." };

export async function answerJoinAction(slug: string, memberId: string, yes: boolean): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const { event } = host;
    const m = (await listMembers(event.id)).find((x) => x.id === memberId && x.status === "asking");
    if (!m) return GONE;
    if (!yes) return (await putOut(event.id, m.id, "asking")) ? { ok: true, message: `${m.name} was turned down.` } : GONE;
    const r = await letIn(event.id, m.id);
    if (r === "full") return { ok: false, error: `Two people are already in for ${m.householdName}. Remove one first.` };
    if (r === null) return GONE;
    const mail = await sendCardMail(m.email, `You can see ${event.name.en} now`, letInEmail({ name: m.name, event: event.name.en, family: m.householdName, url: `${await publicBaseUrl()}/e/${event.slug}` }));
    return { ok: true, message: `${m.name} is in, for ${m.householdName}.${mail === "sent" ? " We’ve emailed them." : " Tell them, as the email didn’t go."}` };
  });
}

export async function removeFriendAction(slug: string, memberId: string): Promise<Answer> {
  return asOwner(slug, async (host) => {
    const m = (await listMembers(host.event.id)).find((x) => x.id === memberId && x.status === "in");
    if (!m || !(await putOut(host.event.id, m.id, "in"))) return { ok: false, error: "They were already removed." };
    return { ok: true, message: `${m.name} can’t see this event any more.` };
  });
}
