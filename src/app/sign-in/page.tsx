import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { signedInUser } from "@/lib/host";
import { small } from "../friends/kit";
import { Frame } from "../friends/Shell";
import SignInBox from "../friends/SignInBox";

export const dynamic = "force-dynamic";

/** Signing in again later, without a family's link: Google or a code, for a login that exists. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: to, error } = await searchParams;
  const next = safeNext(to, "/host");
  if ((await signedInUser()).ok) redirect(next);
  return (
    <Frame>
      <SignInBox from={null} next={next} error={error ? "Google sign-in didn’t work. Try again, or get a code by email." : undefined} />
      <p className={small}>First time? Use the email your host has for you, or open the link they sent.</p>
    </Frame>
  );
}
