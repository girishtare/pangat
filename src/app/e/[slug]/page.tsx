import { whenLine } from "@/lib/friends";
import { friendOrSignIn } from "@/lib/guest";
import { chatLink } from "@/lib/sharedExpenses";
import { publicBaseUrl } from "@/lib/site";
import { headsPerFunction, listMembers, type FriendContext } from "@/lib/store/friends";
import { tripRange } from "@/lib/trip";
import { shortTime, shortWhen } from "@/lib/when";
import { box, H1, H2, outline, primary, quiet, small } from "../../friends/kit";
import { FriendShell, NoWayIn } from "../../friends/Shell";
import FamilyAsks from "./FamilyAsks";

export const dynamic = "force-dynamic";

const longDay = (iso: string, month: "long" | "short" = "long") =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month, timeZone: "Asia/Kolkata" }).format(new Date(iso)).replace(",", "");

/** "3 of you, all three days. 3 non-veg." */
function replyLine({ functions, reply, event }: FriendContext): string {
  const parts = functions.map((f) => ({ name: event.kind === "trip" ? longDay(f.startsAt, "short") : f.name, heads: reply.find((r) => r.functionId === f.id)?.heads ?? 0 }));
  const most = Math.max(0, ...parts.map((p) => p.heads));
  if (!most) return "You said you can’t come.";
  const when = whenLine(parts, event.kind === "trip");
  const nonveg = Math.max(0, ...reply.map((r) => r.nonveg));
  return `${event.inviteFor === "person" ? "You’re coming" : most === 1 ? "1 person" : `${most} of you`}${when ? `, ${when.replace(/^All/, "all")}` : ""}.${functions.some((f) => f.asksVeg) ? event.inviteFor === "person" ? (nonveg ? " Non-veg." : " Veg.") : ` ${nonveg || "No"} non-veg.` : ""}`;
}

export default async function FriendEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const friend = await friendOrSignIn(slug);
  if (!friend) return <NoWayIn />;
  const { event, functions, household } = friend;
  const trip = event.kind === "trip";
  // With the guest list switched off, how many are coming stays private too.
  const [heads, members, base] = await Promise.all([event.access.list ? headsPerFunction(friend) : null, listMembers(event.id, household.id), publicBaseUrl()]);
  const venues = new Set(functions.map((f) => f.venue ?? ""));
  const one = functions.length > 0 && venues.size === 1 ? functions[0] : null;
  // Each invitation is for one person: nobody else at home joins from it.
  const mine = event.inviteFor === "person";
  const inNow = members.filter((m) => m.status === "in");
  const share = `This is our family’s link for ${event.name}: ${base}/join/${household.token}\n\nSign in with Google or a code by email, and I’ll let you in.`;

  return (
    <FriendShell friend={friend} current="event">
      <div>
        <h1 className={H1}>{event.name}</h1>
        {functions.length > 0 && <p className="mt-1.5 font-semibold">{trip ? tripRange(functions.map((f) => f.startsAt), "en", "long") : functions.length === 1 ? `${longDay(functions[0].startsAt)}, ${shortTime(functions[0].startsAt)}` : longDay(functions[0].startsAt)}</p>}
        {one?.venue && <p className="wrap-names">{one.venue}</p>}
      </div>
      {one?.mapUrl && (
        <a href={one.mapUrl} target="_blank" rel="noopener noreferrer" className={outline}>
          Open the map
        </a>
      )}

      {(functions.length > 1 || heads) && (
        <section className={box}>
          <h2 className={H2}>{trip ? "Day by day" : "What’s on"}</h2>
          <ul className="mt-1 divide-y divide-line">
            {functions.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
                <span className="min-w-0">
                  <strong className="wrap-names block font-semibold">{f.name}</strong>
                  <span className={`wrap-names block ${small}`}>
                    {trip ? f.plan : shortWhen(f.startsAt)}
                    {!trip && !one && f.venue && ` · ${f.venue}`}
                  </span>
                  {!one && f.mapUrl && (
                    <a href={f.mapUrl} target="_blank" rel="noopener noreferrer" className={`${quiet} text-[0.9375rem]`} aria-label={`Open the map for ${f.name}`}>
                      Open the map
                    </a>
                  )}
                </span>
                {heads && <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-kumkum">{heads[f.id]} coming</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {friend.reply.length ? (
        <section className={`${box} flex flex-col gap-3`}>
          <h2 className={H2}>Your reply</h2>
          <p>{replyLine(friend)}</p>
          <a href={`/r/${household.token}`} className={outline}>
            Change {mine ? "my" : "our"} reply
          </a>
        </section>
      ) : (
        <section className="flex flex-col gap-3 rounded-[1.25rem] bg-haldi-soft px-4 py-[18px]">
          <h2 className={H2}>You haven’t replied yet</h2>
          <a href={`/r/${household.token}`} className={primary}>
            Reply now
          </a>
        </section>
      )}

      {(!mine || members.length > 1) && <section className={`${box} flex flex-col gap-2.5`}>
        <h2 className={H2}>{mine ? "On this invitation" : "In your family"}</h2>
        <ul className="flex flex-col gap-1">
          {inNow.map((m) => (
            <li key={m.id} className="wrap-names font-semibold">
              {m.name}
              {m.id === friend.memberId && " (you)"}
            </li>
          ))}
        </ul>
        <FamilyAsks slug={slug} asking={members.filter((m) => m.status === "asking").map((m) => ({ id: m.id, name: m.name }))} />
        {inNow.length < 2 && !mine && (
          <>
            <p className={small}>Someone else at home can join too. Send them your link and say yes when they ask.</p>
            <a href={chatLink(null, share)} target="_blank" rel="noopener noreferrer" className={quiet}>
              Send our link on WhatsApp
            </a>
          </>
        )}
      </section>}
    </FriendShell>
  );
}
