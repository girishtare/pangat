import type { AppEvent, AppFunction, AppGuestEvent, AppHostEvent } from "@/lib/appApi";
import { answer, asUser, refuse } from "@/lib/appRoute";
import { forFriend } from "@/lib/friends";
import { costsFor, friendOf } from "@/lib/guest";
import { hostOf, type HostContext, type SignedIn } from "@/lib/host";
import { guestLink, shortLink } from "@/lib/outreach";
import { pageShown } from "@/lib/pages";
import { EMPTY_BOOK, isCollecting, withReplies } from "@/lib/sharedExpenses";
import { familyLabel } from "@/lib/sides";
import { publicBaseUrl } from "@/lib/site";
import { loadNudges } from "@/lib/store/admin";
import { loadExpenses } from "@/lib/store/expenses";
import { headsPerFunction, listMembers, whoIsComing, type FriendContext } from "@/lib/store/friends";
import { loadBook, loadFamilies, loadOwnerName } from "@/lib/store/sharedExpenses";
import { listGuests, loadDashboard } from "@/lib/store/supabase";
import { todayIst } from "@/lib/todo";

export { OPTIONS } from "@/lib/appRoute";

/** One event, whole: the app keeps the answer, so it can be read with no connection. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return asUser(req, async (who) => {
    const event = (await asHost(who, slug)) ?? (await asGuest(who, slug));
    return event ? answer({ ok: true, event }) : refuse("You can’t see this event any more.", 404);
  });
}

type Who = Extract<SignedIn, { ok: true }>;

/** Read as the host, so a one-side co-owner gets only their side. */
async function asHost(who: Who, slug: string): Promise<AppEvent | null> {
  const gate = await hostOf(who, slug);
  if (!gate.ok) return null;
  const { host } = gate;
  const { event } = host;
  const [data, guests, nudges, base, costs] = await Promise.all([loadDashboard(host.client, slug), listGuests(host.client, event.id), loadNudges(event.id), publicBaseUrl(), hostCosts(host)]);
  if (!data) return null;
  const wedding = event.kind === "wedding";
  return {
    as: "host",
    slug,
    name: event.name.en,
    kind: event.kind,
    side: host.side,
    owner: host.canManage,
    cutoffAt: event.cutoffAt,
    yesShowRate: event.yesShowRate,
    pendingShowRate: event.pendingShowRate,
    functions: host.functions.map((f): AppFunction => ({ id: f.id, name: f.name.en, startsAt: f.startsAt, venue: f.venue, mapUrl: f.mapUrl, plan: f.plan, catered: f.catered, vegOnly: f.vegOnly })),
    facts: data.facts,
    families: guests
      .map((g) => ({
        id: g.id,
        name: g.nameEn,
        label: familyLabel({ side: wedding ? g.side : null, groupId: g.groupId }, event.groups),
        place: g.location,
        mobile: g.mobile,
        emails: g.emails,
        notes: g.notes,
        count: g.softCap,
        functionIds: g.functionIds,
        replied: g.replied,
        invited: g.invite.waSent || g.invite.cardSent || !!nudges.get(g.id)?.invite,
        invitedAt: nudges.get(g.id)?.invite ?? null,
        link: g.linkCode ? shortLink(base, g.linkCode) : guestLink(base, g.token, "link"),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    costs,
  } satisfies AppHostEvent;
}

/** The owner's only, as on the Expenses page. */
async function hostCosts(host: HostContext): Promise<AppHostEvent["costs"]> {
  const { event } = host;
  if (!host.canManage || !pageShown(event, "expenses")) return null;
  if (event.kind === "wedding") return { is: "wedding", ...(await loadExpenses(host.client, event.id)) };
  const [saved, families, name] = await Promise.all([loadBook(host.client, event.id), loadFamilies(host.client, event.id), loadOwnerName(event.id, host.userId)]);
  const book = withReplies(saved, families, name);
  const last = host.functions.map((f) => todayIst(Date.parse(f.startsAt))).sort().at(-1) ?? null;
  return { is: "shared", book, advances: isCollecting(book, last, todayIst()) };
}

/** What the friend's pages show, and nothing more: the host's switches and forFriend apply. */
async function asGuest(who: Who, slug: string): Promise<AppGuestEvent | null> {
  const friend = await friendOf(who, slug);
  if (!friend) return null;
  const { event, household } = friend;
  const [heads, coming, members, base, costs] = await Promise.all([
    event.access.list ? headsPerFunction(friend) : null,
    event.access.list ? whoIsComing(friend) : null,
    listMembers(event.id, household.id),
    publicBaseUrl(),
    event.access.costs ? friendCosts(friend) : null,
  ]);
  return {
    as: "guest",
    slug,
    name: event.name,
    kind: event.kind,
    hostName: event.hostName,
    family: { id: household.id, name: household.name },
    functions: friend.functions.map((f) => ({ id: f.id, name: f.name, startsAt: f.startsAt, venue: f.venue, mapUrl: f.mapUrl, plan: f.plan, catered: f.asksVeg, vegOnly: false })),
    reply: friend.reply,
    replyUrl: `${base}/r/${household.token}`,
    heads,
    coming,
    members: members.map((m) => ({ name: m.name, asking: m.status === "asking", you: m.userId === who.userId })),
    costs,
  };
}

async function friendCosts(friend: FriendContext): Promise<AppGuestEvent["costs"]> {
  const { book, me, advances } = await costsFor(friend);
  // Until the host splits the costs, friends see none of them.
  if (!book.splitting) return { book: EMPTY_BOOK, me: null, advances: false };
  return { book: forFriend(book, me), me, advances };
}
