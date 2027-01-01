import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { signedInUser } from "./host";
import { isCollecting, withReplies, type SharedBook } from "./sharedExpenses";
import { admin } from "./store/admin";
import { friendContext, lastDay, type FriendContext } from "./store/friends";
import { joinSavedEvents } from "./store/group";
import { loadBook, loadFamilies } from "./store/sharedExpenses";
import { todayIst } from "./todo";

/** A signed-in friend of an event, or why not. Once per request. */
export const friendGate = cache(async (slug: string): Promise<{ ok: true; userId: string; friend: FriendContext } | { ok: false; reason: "signed_out" | "not_in" }> => {
  const who = await signedInUser();
  if (!who.ok) return { ok: false, reason: "signed_out" };
  const friend = await friendOf(who, slug);
  return friend ? { ok: true, userId: who.userId, friend } : { ok: false, reason: "not_in" };
});

/** Null: not in. Someone not in yet is let in when the host has saved their email since. */
export async function friendOf(who: { userId: string; email: string }, slug: string): Promise<FriendContext | null> {
  return (await friendContext(slug, who.userId)) ?? ((await joinSavedEvents(who.userId, who.email)) ? friendContext(slug, who.userId, new AbortController().signal) : null);
}

/** For pages: signed-out people sign in first; null = say they can't see this event. */
export async function friendOrSignIn(slug: string, page = ""): Promise<FriendContext | null> {
  const gate = await friendGate(slug);
  if (gate.ok) return gate.friend;
  if (gate.reason === "signed_out") redirect(`/sign-in?next=${encodeURIComponent(`/e/${slug}${page}`)}`);
  return null;
}

/** The costs as they are: for the server only. forFriend() is what a page may pass on. */
export async function costsFor(friend: FriendContext): Promise<{ book: SharedBook; me: string | null; advances: boolean }> {
  const [saved, families, last] = await Promise.all([loadBook(admin(), friend.event.id), loadFamilies(admin(), friend.event.id), lastDay(friend.event.id)]);
  const book = withReplies(saved, families, friend.event.hostName, friend.event.inviteFor === "person");
  return { book, me: book.people.find((p) => p.householdId === friend.household.id)?.id ?? null, advances: isCollecting(book, last, todayIst()) };
}
