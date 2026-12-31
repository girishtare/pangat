import { redirect } from "next/navigation";
import { forFriend } from "@/lib/friends";
import { costsFor, friendOrSignIn } from "@/lib/guest";
import { H1 } from "../../../friends/kit";
import { FriendShell, NoWayIn } from "../../../friends/Shell";
import FriendCosts from "./FriendCosts";

export const dynamic = "force-dynamic";

/** What it cost and who owes whom, for everyone sharing. Design: 31 Dec. */
export default async function FriendCostsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const friend = await friendOrSignIn(slug, "/costs");
  if (!friend) return <NoWayIn />;
  const { event } = friend;
  if (!event.access.costs) redirect(`/e/${slug}`);
  const { book, me, advances } = await costsFor(friend);
  return (
    <FriendShell friend={friend} current="costs">
      {book.splitting ? (
        <FriendCosts slug={slug} eventName={event.name} host={{ name: event.hostName, phone: event.contactPhone }} book={forFriend(book, me)} me={me} advances={advances} canAdd={event.access.add} />
      ) : (
        <>
          <h1 className={H1}>Costs</h1>
          <p>{event.hostName} hasn’t split the costs yet. When they do, you’ll see every expense here, and who owes whom.</p>
        </>
      )}
    </FriendShell>
  );
}
