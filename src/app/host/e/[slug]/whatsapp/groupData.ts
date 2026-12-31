import "server-only";
import { groupLinkText, guessFamily } from "@/lib/group";
import type { HostContext } from "@/lib/host";
import { chatLink } from "@/lib/sharedExpenses";
import { publicBaseUrl } from "@/lib/site";
import { listMembers } from "@/lib/store/friends";
import { guessList, listWaiting, loadGroupLink } from "@/lib/store/group";
import type { GuestRow } from "@/lib/store/supabase";
import { tripRange } from "@/lib/trip";
import type { GroupLinkProps } from "./GroupLink";

/** What the owner's Invitations page shows about the group link. */
export async function groupLinkData(host: HostContext, families: GuestRow[]): Promise<GroupLinkProps> {
  const { event } = host;
  const [link, waiting, members, base] = await Promise.all([loadGroupLink(event.id), listWaiting(event.id), listMembers(event.id), publicBaseUrl()]);
  const list = families.map((f) => ({ id: f.id, name: f.nameEn })).sort((a, b) => a.name.localeCompare(b.name));
  const guesses = guessList(list, members);
  const url = `${base}/g/${link.code}`;
  const when = tripRange(host.functions.map((f) => f.startsAt), "en", "long");
  return {
    slug: event.slug,
    state: !link.signIn ? "off" : link.over ? "over" : link.open ? "open" : "closed",
    url,
    event: event.name.en,
    line: `${when ? `${when}. ` : ""}Are you coming?`,
    send: chatLink(null, groupLinkText({ event: event.name.en, when, link: url })),
    families: list,
    saved: families.filter((f) => f.emails.length).length,
    waiting: waiting.map((w) => ({ id: w.id, name: w.name, email: w.email, heads: w.heads, guess: guessFamily(w.name, guesses) })),
    joined: members.filter((m) => m.status === "in").map((m) => ({ id: m.id, family: m.householdName, name: m.name, email: m.email })),
  };
}
