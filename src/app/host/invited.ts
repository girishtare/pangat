import "server-only";
import { formatRupees as rs } from "@/lib/expenses";
import { costsFor } from "@/lib/guest";
import { advanceFrom, askOf, balances } from "@/lib/sharedExpenses";
import { friendEvents, type FriendContext } from "@/lib/store/friends";
import { tripRange } from "@/lib/trip";
import { shortWhen } from "@/lib/when";

/** An event someone is invited to, for Your events. */
export interface InvitedEvent {
  slug: string;
  name: string;
  kind: string;
  family: string;
  startsAt: string | null;
  when: string | null;
  /** The one thing worth saying: no reply yet, or what they owe. */
  line: { text: string; owes: boolean } | null;
}

async function lineFor(f: FriendContext): Promise<InvitedEvent["line"]> {
  if (!f.reply.length) return { text: "You haven’t replied yet", owes: true };
  if (!f.event.access.costs) return null;
  const { book, me, advances } = await costsFor(f);
  const self = book.people.find((p) => p.id === me);
  if (!book.splitting || !self) return null;
  if (advances) {
    const left = askOf(book.ask!, self) - advanceFrom(book, self.id);
    return left > 0 ? { text: `${rs(left)} to send`, owes: true } : null;
  }
  const v = balances(book).get(self.id)!.balance;
  return v < 0 ? { text: `You owe ${rs(-v)}`, owes: true } : v > 0 ? { text: `You get back ${rs(v)}`, owes: false } : null;
}

export async function invitedEvents(userId: string): Promise<InvitedEvent[]> {
  const list = await friendEvents(userId);
  return Promise.all(
    list.map(async (f) => {
      const at = f.functions.map((x) => x.startsAt);
      return {
        slug: f.event.slug,
        name: f.event.name,
        kind: f.event.kind,
        family: f.household.name,
        startsAt: at[0] ?? null,
        when: !at.length ? null : f.event.kind === "trip" ? tripRange(at) : shortWhen(at[0]),
        line: await lineFor(f),
      };
    }),
  );
}
