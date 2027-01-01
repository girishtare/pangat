import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signedInUser } from "@/lib/host";
import { mailConfigured } from "@/lib/mail";
import { chatLink } from "@/lib/sharedExpenses";
import { isDemo } from "@/lib/store";
import { mid } from "@/lib/friends";
import { joinTarget, membershipOf } from "@/lib/store/friends";
import { hostClient } from "@/lib/supabase/session";
import { isPlausibleToken } from "@/lib/token";
import JoinBox from "../../friends/JoinBox";
import { box, H1, outline, primary, quiet, small } from "../../friends/kit";
import { Frame, OtherEmail } from "../../friends/Shell";
import SignInBox from "../../friends/SignInBox";

export const dynamic = "force-dynamic";

/** Signing in from a family's own link: sign in, then join as that family (or wait for a yes). */
export default async function JoinPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const target = isPlausibleToken(token) && !isDemo() ? await joinTarget(token) : null;
  if (!target) notFound();
  const { event, householdName, joined } = target;
  const reply = `/r/${token}`;
  const here = `/join/${token}`;

  if (!event.access.signIn) {
    return (
      <Frame title={event.name} line={householdName}>
        <h1 className={H1}>Signing in is off for this event</h1>
        <p>You can still reply, or change your reply.</p>
        <a href={reply} className={primary}>
          Open our reply
        </a>
      </Frame>
    );
  }

  const who = await signedInUser();
  if (!who.ok) {
    const { error } = await searchParams;
    return (
      <Frame title={event.name} line={householdName}>
        <SignInBox from={{ token }} next={here} back={reply} error={error ? "Google sign-in didn’t work. Try again, or get a code by email." : undefined} />
      </Frame>
    );
  }

  if (event.ownerId === who.userId) {
    return (
      <Frame title={event.name}>
        <h1 className={H1}>You’re hosting this event</h1>
        <p>This is the link of {householdName}. Send it to them; you see everything on your own pages.</p>
        <Link href={`/host/e/${event.slug}`} className={primary}>
          Open your event
        </Link>
      </Frame>
    );
  }

  const m = await membershipOf(event.id, who.userId);
  if (m?.status === "in") {
    if (m.householdId === target.householdId) redirect(`/e/${event.slug}`);
    return (
      <Frame title={event.name}>
        <h1 className={H1}>You’re already in as {m.householdName}</h1>
        <p>This is another family’s link. You can only be in one family for each event.</p>
        <Link href={`/e/${event.slug}`} className={primary}>
          Open the event
        </Link>
        <OtherEmail email={who.email} next={here} />
      </Frame>
    );
  }

  if (m?.status === "asking" && m.householdId === target.householdId) {
    const first = joined[0];
    const ask = `Hi, I’ve asked to join ${householdName} for ${event.name} on Pangat. Please open the event and tap Let in. ${m.name}`;
    return (
      <Frame title={event.name} line={householdName}>
        <h1 className={H1}>Waiting for a yes</h1>
        <p>
          {first ? `${first} has already joined for this family, so ${first} or ${mid(event.hostName)} needs` : `${event.hostName} needs`} to let you in, {m.name}.{" "}
          {mailConfigured() ? "You’ll get an email when they do." : "Open this page again once they have."}
        </p>
        <a href={chatLink(null, ask)} target="_blank" rel="noopener noreferrer" className={primary}>
          Message {first ?? mid(event.hostName)} on WhatsApp
        </a>
        <a href={here} className={outline}>
          Check again
        </a>
        <p className={small}>This keeps a forwarded link from letting strangers in.</p>
        <OtherEmail email={who.email} next={here} />
      </Frame>
    );
  }

  // Their Google name, when there is one.
  const claims = (await (await hostClient())?.auth.getClaims())?.data?.claims;
  const known = (claims?.user_metadata as { full_name?: unknown } | undefined)?.full_name;
  return (
    <Frame title={event.name} line={householdName}>
      <h1 className={H1}>You’re joining as {householdName}</h1>
      <p>Because you opened their link. You’ll see the event, and what you add counts for this family.</p>
      <JoinBox token={token} name={m?.name ?? (typeof known === "string" ? known.slice(0, 60) : "")}>
        <a href={reply} className={`${quiet} !self-center`}>
          This isn’t my family
        </a>
      </JoinBox>
      <p className={small}>{event.hostName} sees who has joined. Other guests see your name, never your email or phone number.</p>
      <OtherEmail email={who.email} next={here} />
    </Frame>
  );
}
