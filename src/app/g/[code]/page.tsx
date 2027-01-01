import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { googleName } from "@/lib/friends";
import { signedInUser } from "@/lib/host";
import { mailConfigured } from "@/lib/mail";
import { isLinkCode } from "@/lib/outreach";
import { publicBaseUrl } from "@/lib/site";
import { isDemo } from "@/lib/store";
import { friendContext } from "@/lib/store/friends";
import { askHost, groupTarget, joinByEmail, sendDueNotices, waitingAs } from "@/lib/store/group";
import { loadHousehold } from "@/lib/store/admin";
import { hostClient } from "@/lib/supabase/session";
import { tripRange } from "@/lib/trip";
import { FirstReply, NameBox, WaitingReply } from "../../friends/GroupBoxes";
import { box, H1, outline, primary, quiet, small } from "../../friends/kit";
import { signOutTo } from "../../friends/actions";
import { Frame } from "../../friends/Shell";
import SignInBox from "../../friends/SignInBox";

export const dynamic = "force-dynamic";

/**
 * The one link for a group (owner, 31 Dec). Before signing in, and until the
 * host has placed someone, it shows the event's name and date and nothing
 * else: not even whose event it is.
 */
export default async function GroupPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ in?: string; error?: string }> }) {
  const { code } = await params;
  const target = isLinkCode(code) && !isDemo() ? await groupTarget(code) : null;
  const who = await signedInUser();

  if (!target?.works) {
    return (
      <Frame>
        <h1 className={H1}>This link no longer works</h1>
        <p>Ask whoever shared it for the new one.</p>
        <p className={small}>{who.ok ? "Already in? You’ll still find the event in Your events." : "Already in? Sign in and you’ll still see the event."}</p>
        <Link href={who.ok ? "/host?all=1" : "/sign-in?next=%2Fhost%3Fall%3D1"} className={outline}>
          {who.ok ? "Your events" : "Sign in"}
        </Link>
      </Frame>
    );
  }

  const { event, starts, canReply } = target;
  const one = event.inviteFor === "person";
  const here = `/g/${code}`;
  const when = tripRange(starts, "en", "long");
  const sp = await searchParams;

  if (!who.ok) {
    if (sp.in || sp.error) {
      return (
        <Frame title={event.name} line={when ?? undefined}>
          <SignInBox from={{ group: code }} next={here} back={here} error={sp.error ? "Google sign-in didn’t work. Try again, or get a code by email." : undefined} />
        </Frame>
      );
    }
    return (
      <Frame>
        <div className="pb-6 pt-14 text-center">
          <h1 className="wrap-names font-display text-[2.25rem] leading-tight">{event.name}</h1>
          {when && <p className="mt-3.5 text-[1.1875rem]">{when}</p>}
        </div>
        <Link href={`${here}?in=1`} className={primary}>
          Sign in or sign up
        </Link>
        <p className={`${small} text-center`}>Sign in to see the event and reply.</p>
      </Frame>
    );
  }

  if (event.ownerId === who.userId) {
    return (
      <Frame title={event.name}>
        <h1 className={H1}>You’re hosting this event</h1>
        <p>This is your group’s link. Send it to them; you see everything on your own pages.</p>
        <Link href={`/host/e/${event.slug}/whatsapp`} className={primary}>
          Open Invitations
        </Link>
      </Frame>
    );
  }

  // Their Google name, when there is one.
  const claims = (await (await hostClient())?.auth.getClaims())?.data?.claims;
  const known = googleName(claims?.user_metadata);

  if (await joinByEmail(event.id, who.userId, known, who.email)) {
    const friend = await friendContext(event.slug, who.userId);
    if (!friend || friend.reply.length || !canReply || !friend.functions.length) redirect(`/e/${event.slug}`);
    const cap = (await loadHousehold(event.id, friend.household.id))?.softCap;
    return (
      <Frame title={event.name} line={friend.household.name}>
        <p role="status" className="wrap-names rounded-xl bg-kumkum-soft px-3.5 py-2.5 font-semibold text-kumkum">
          Hello {friend.name.split(" ")[0]}. You’re on {event.hostName === "The host" ? "the" : `${event.hostName}’s`} guest list.{event.inviteFor === "person" ? " The invitation is only for you." : event.inviteFor === "family" ? " The invitation is for you and your family." : ""}
        </p>
        <div>
          <h1 className={H1}>Are you coming?</h1>
          {when && <p className="mt-1.5">{when}</p>}
        </div>
        <FirstReply slug={event.slug} token={friend.household.token} start={one ? 1 : (cap ?? 2)} one={one} />
        <p className={small}>{event.kind === "trip" ? one ? "Your days and food come next, as on your own link." : "Days and non-veg come next, as on your own link." : "The details come next, as on your own link."}</p>
        <Link href={`/e/${event.slug}`} className={`${quiet} !self-center`}>
          Reply later
        </Link>
      </Frame>
    );
  }

  let waiting = await waitingAs(event.id, who.userId);
  if (!waiting && known) {
    await askHost(event.id, who.userId, known, who.email);
    const base = await publicBaseUrl();
    after(() => sendDueNotices(base).catch((e) => console.error("group notices failed", e)));
    waiting = { name: known, status: "waiting", heads: null };
  }

  const another = (className: string) => (
    <form action={signOutTo.bind(null, `${here}?in=1`)}>
      <button type="submit" className={className}>
        Use another email
      </button>
    </form>
  );

  if (!waiting) {
    return (
      <Frame title={event.name} line={when ?? undefined}>
        <h1 className={H1}>What’s your name?</h1>
        <p>The host doesn’t have this email address yet, so we’ll ask them who you are.</p>
        <NameBox code={code} />
        <div>
          <p className={`${small} [overflow-wrap:anywhere]`}>You signed in as {who.email}.</p>
          {another(quiet)}
        </div>
      </Frame>
    );
  }

  if (waiting.status === "no") {
    return (
      <Frame title={event.name} line={when ?? undefined}>
        <h1 className={H1}>The host couldn’t place you</h1>
        <p>If you were invited, ask whoever shared the link, or sign in with another email.</p>
        {another(outline)}
      </Frame>
    );
  }

  return (
    <Frame title={event.name} line={when ?? undefined}>
      <div>
        <h1 className={H1}>We’ve told the host</h1>
        <p className="mt-1.5">They’ll check who you are. {mailConfigured() ? "You’ll get an email when you’re in, and this" : "Once you’re in, this"} link will open the event.</p>
      </div>
      <section className={box}>
        <p className={small}>You signed in as</p>
        <p className="[overflow-wrap:anywhere]">
          <strong className="font-semibold">{waiting.name}</strong>
          <br />
          {who.email}
        </p>
        {another(quiet)}
      </section>
      {canReply && <WaitingReply code={code} heads={waiting.heads} one={one} />}
    </Frame>
  );
}
