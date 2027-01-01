import type { Metadata } from "next";
import Link from "next/link";
import { signedInUser } from "@/lib/host";
import { accountPlan } from "@/lib/store/account";
import { Frame, OtherEmail } from "../../friends/Shell";
import { box, H1, H2, primary, quiet } from "../../friends/kit";
import DeleteForm from "./DeleteForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Delete your account · Pangat" };

/** Also the public page an app store links to, so it explains itself signed out. */
export default async function DeleteAccountPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const [{ done }, who] = await Promise.all([searchParams, signedInUser()]);
  if (who.ok) {
    return (
      <Frame
        right={
          <Link href="/host?all=1" className={`${quiet} !self-center shrink-0`}>
            Your events
          </Link>
        }
      >
        <h1 className={H1}>Delete your account</h1>
        <OtherEmail email={who.email} next="/account/delete" />
        <DeleteForm plan={await accountPlan(who.userId)} email={who.email} />
      </Frame>
    );
  }
  if (done) {
    return (
      <Frame>
        <h1 className={H1}>Your account is deleted</h1>
        <p>You’re signed out. If you need Pangat again, you can make a new account with the same email.</p>
        <Link href="/" className={primary}>
          Go to Pangat
        </Link>
      </Frame>
    );
  }
  return (
    <Frame>
      <h1 className={H1}>Delete your Pangat account</h1>
      <p>Sign in with the email you use for Pangat. You then see exactly what goes, and confirm. It’s done at once and can’t be undone.</p>
      <Link href={`/sign-in?next=${encodeURIComponent("/account/delete")}`} className={primary}>
        Sign in to delete it
      </Link>
      <section className={box}>
        <h2 className={H2}>What is deleted</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>Your login and your email address, also where a host saved it for you.</li>
          <li>Your contacts and groups.</li>
          <li>Events you host, unless you pass them to a co-owner.</li>
        </ul>
      </section>
      <section className={box}>
        <h2 className={H2}>What stays</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>At events you’re invited to: your family’s name and reply, and its part in the shared costs. The host and the other families need them. Ask the host to remove them.</li>
          <li>At an event you pass on: its guest list and costs, with your name on what you paid.</li>
        </ul>
      </section>
      <p>Only replied from a link, without signing in? Then you have no account. Ask your host to remove your reply.</p>
    </Frame>
  );
}
