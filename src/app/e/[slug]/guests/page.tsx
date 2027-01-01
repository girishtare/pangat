import { redirect } from "next/navigation";
import { friendOrSignIn } from "@/lib/guest";
import { whoIsComing } from "@/lib/store/friends";
import { box, H1, small } from "../../../friends/kit";
import { FriendShell, NoWayIn } from "../../../friends/Shell";

export const dynamic = "force-dynamic";

/** Names and replies. Phone numbers and emails never leave the server. */
export default async function FriendGuestsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const friend = await friendOrSignIn(slug, "/guests");
  if (!friend) return <NoWayIn />;
  if (!friend.event.access.list) redirect(`/e/${slug}`);
  const all = await whoIsComing(friend);
  const rank = (h: number | null) => (h ? 0 : h === null ? 1 : 2);
  const rows = [...all].sort((a, b) => rank(a.heads) - rank(b.heads));
  const people = all.reduce((n, f) => n + (f.heads ?? 0), 0);
  const one = friend.event.inviteFor === "person";
  const families = all.filter((f) => f.heads).length;
  return (
    <FriendShell friend={friend} current="guests">
      <div>
        <h1 className={H1}>{people === 1 ? "1 person is coming" : `${people || "Nobody"} ${people ? "people are" : "is"} coming${people ? "" : " yet"}`}</h1>
        <p className="mt-1.5">
          {families > 0 && !one && `${families === 1 ? "1 family is" : `${families} families are`} in. `}
          {friend.event.hostName} is hosting.
        </p>
      </div>
      <section className={`${box} !py-1.5`}>
        <ul className="divide-y divide-line">
          {rows.map((f) => (
            <li key={f.id} className="flex min-h-[3.75rem] items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <strong className="wrap-names block font-semibold">
                  {f.name}
                  {f.id === friend.household.id && " (you)"}
                </strong>
                {f.when && <span className={`block ${small}`}>{f.when}</span>}
              </span>
              <span className={`shrink-0 whitespace-nowrap ${f.heads ? "font-semibold text-kumkum" : small}`}>{f.heads === null ? "Not replied yet" : f.heads ? `${f.heads} coming` : "Can’t come"}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className={small}>You see names and replies. Phone numbers and emails stay private.</p>
    </FriendShell>
  );
}
