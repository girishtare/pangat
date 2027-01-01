import "server-only";
import type { AppEvent, AppFunction, AppGuestEvent, AppHostEvent } from "./appApi";
import { familyForm } from "./appForms";
import { loadSettings } from "./appSettings";
import { forFriend, hasFriends } from "./friends";
import { costsFor, friendOf } from "./guest";
import { hostOf, type HostContext, type SignedIn } from "./host";
import { asksFor } from "./inviteFor";
import { guestLink, shortLink } from "./outreach";
import { pageShown } from "./pages";
import { EMPTY_BOOK, isCollecting, withReplies } from "./sharedExpenses";
import { familyLabel } from "./sides";
import { publicBaseUrl } from "./site";
import { getStore } from "./store";
import { loadNudges } from "./store/admin";
import { loadExpenses } from "./store/expenses";
import { headsPerFunction, listMembers, loadAccess, whoIsComing, type FriendContext } from "./store/friends";
import { loadBook, loadFamilies, loadOwnerName } from "./store/sharedExpenses";
import { listGuests, loadDashboard } from "./store/supabase";
import { todayIst } from "./todo";

// One event as the Android app keeps it: whole, so it can be read with no connection.

/** As the host, else as a friend; null when they can't see it. */
export const appEvent = async (who: Who, slug: string): Promise<AppEvent | null> => (await asHost(who, slug)) ?? (await asGuest(who, slug));

/** The app changes the guest list and the costs of every kind of event but weddings. */
export const canEdit = (kind: string) => kind !== "wedding";

type Who = Extract<SignedIn, { ok: true }>;

/** Read as the host, so a one-side co-owner gets only their side. */
async function asHost(who: Who, slug: string): Promise<AppEvent | null> {
  const gate = await hostOf(who, slug);
  if (!gate.ok) return null;
  const { host } = gate;
  const { event } = host;
  const [data, guests, nudges, base, costs, settings] = await Promise.all([loadDashboard(host.client, slug), listGuests(host.client, event.id, canEdit(event.kind)), loadNudges(event.id), publicBaseUrl(), hostCosts(host), loadSettings(host)]);
  if (!data) return null;
  const wedding = event.kind === "wedding";
  return {
    as: "host",
    slug,
    name: event.name.en,
    kind: event.kind,
    ...(asksFor(event.kind) && { inviteFor: event.inviteFor }),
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
        // A count typed before each invitation was for one person is kept, not shown.
        count: event.inviteFor === "person" ? null : g.softCap,
        functionIds: g.functionIds,
        replied: g.replied,
        invited: g.invite.waSent || g.invite.cardSent || !!nudges.get(g.id)?.invite,
        invitedAt: nudges.get(g.id)?.invite ?? null,
        link: g.linkCode ? shortLink(base, g.linkCode) : guestLink(base, g.token, "link"),
        ...(canEdit(event.kind) && { form: familyForm(g), replies: g.responses }),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    ...(canEdit(event.kind) && { edit: { askArrival: event.askArrival, secondLang: event.secondLang, groups: event.groups.map((g) => ({ id: g.id, name: g.name.en })), emails: hasFriends(event.kind) } }),
    ...(settings && { settings }),
    costs,
  } satisfies AppHostEvent;
}

/** The owner's only, as on the Expenses page. */
async function hostCosts(host: HostContext): Promise<AppHostEvent["costs"]> {
  const { event } = host;
  if (!host.canManage || !pageShown(event, "expenses")) return null;
  if (event.kind === "wedding") return { is: "wedding", ...(await loadExpenses(host.client, event.id)) };
  const [saved, families, name, access] = await Promise.all([
    loadBook(host.client, event.id),
    loadFamilies(host.client, event.id),
    loadOwnerName(event.id, host.userId),
    hasFriends(event.kind) ? loadAccess(event.id) : null,
  ]);
  const book = withReplies(saved, families, name, event.inviteFor === "person");
  const last = host.functions.map((f) => todayIst(Date.parse(f.startsAt))).sort().at(-1) ?? null;
  return { is: "shared", book, advances: isCollecting(book, last, todayIst()), edit: { families, friendsSee: !!access?.signIn && access.costs } };
}

/** What the friend's pages show, and nothing more: the host's switches and forFriend apply. */
async function asGuest(who: Who, slug: string): Promise<AppGuestEvent | null> {
  const friend = await friendOf(who, slug);
  if (!friend) return null;
  const { event, household } = friend;
  const [heads, coming, members, base, form, costs] = await Promise.all([
    event.access.list ? headsPerFunction(friend) : null,
    event.access.list ? whoIsComing(friend) : null,
    listMembers(event.id, household.id),
    publicBaseUrl(),
    getStore().getHouseholdByToken(household.token),
    event.access.costs ? friendCosts(friend) : null,
  ]);
  return {
    as: "guest",
    slug,
    name: event.name,
    kind: event.kind,
    inviteFor: event.inviteFor,
    hostName: event.hostName,
    family: { id: household.id, name: household.name },
    functions: friend.functions.map((f) => ({ id: f.id, name: f.name, startsAt: f.startsAt, venue: f.venue, mapUrl: f.mapUrl, plan: f.plan, catered: f.asksVeg, vegOnly: false })),
    reply: friend.reply,
    ...(form && { form }),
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
  return { book: forFriend(book, me), me, advances, canAdd: friend.event.access.add };
}
