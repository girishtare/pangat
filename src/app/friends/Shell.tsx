import Link from "next/link";
import type { ReactNode } from "react";
import type { FriendContext } from "@/lib/store/friends";
import Logo from "../ui/Logo";
import { NavPending } from "../ui/NavPending";
import { signOutTo } from "./actions";
import { H1, primary, quiet } from "./kit";

/** The frame of every friends' page: a white bar on top and one column, on phones and laptops alike. */
export function Frame({ title, line, right, nav, children }: { title?: string; line?: string; right?: ReactNode; nav?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-paper text-[1.0625rem] leading-normal text-ink">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex min-h-16 w-full max-w-[45rem] items-center gap-3 px-[18px] py-2">
          <Logo className="h-8 shrink-0" />
          <span className="min-w-0 flex-1 leading-tight">
            {title && <strong className="block truncate text-base font-bold">{title}</strong>}
            {line && <span className="block truncate text-sm text-ink-soft">{line}</span>}
          </span>
          {right}
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-[45rem] flex-1 flex-col gap-4 px-[18px] pb-8 pt-5">
        {children}
      </main>
      {nav}
    </div>
  );
}

const PLACES = [
  { key: "event", path: "", label: "Event" },
  { key: "guests", path: "/guests", label: "Who’s coming" },
  { key: "costs", path: "/costs", label: "Costs" },
] as const;

/** One event as a friend sees it. */
export function FriendShell({ friend, current, children }: { friend: FriendContext; current: (typeof PLACES)[number]["key"]; children: ReactNode }) {
  const { event, household } = friend;
  const places = PLACES.filter((p) => p.key === "event" || (p.key === "guests" ? event.access.list : event.access.costs));
  return (
    <Frame
      title={event.name}
      line={household.name}
      right={
        <Link href="/host?all=1" className="inline-flex min-h-11 shrink-0 items-center text-[0.9375rem] font-semibold text-kumkum underline underline-offset-[3px]">
          All events
        </Link>
      }
      nav={
        places.length > 1 && (
          <nav aria-label="Event" className="sticky bottom-0 border-t border-line bg-card">
            <ul className="mx-auto flex w-full max-w-[45rem] gap-1.5 px-2.5 py-2">
              {places.map((p) => (
                <li key={p.key} className="flex-1">
                  <Link
                    href={`/e/${event.slug}${p.path}`}
                    aria-current={p.key === current ? "page" : undefined}
                    className={`relative flex min-h-[3.25rem] items-center justify-center gap-1.5 rounded-xl px-1 text-center text-sm font-semibold leading-tight ${p.key === current ? "bg-kumkum-soft text-kumkum" : "text-ink-soft hover:text-ink"}`}
                  >
                    {p.label}
                    <NavPending className="absolute right-1.5 top-1.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )
      }
    >
      {children}
    </Frame>
  );
}

/** Signed in, but not in for this event (or the host has switched it off). */
export function NoWayIn() {
  return (
    <Frame>
      <h1 className={H1}>You can’t see this event</h1>
      <p>Open your family’s link again and sign in from there. If that doesn’t help, ask the person who invited you.</p>
      <Link href="/host?all=1" className={primary}>
        Your events
      </Link>
    </Frame>
  );
}

export function OtherEmail({ email, next }: { email: string; next: string }) {
  return (
    <form action={signOutTo.bind(null, next)} className="text-[0.9375rem] text-ink-soft">
      Signed in as <span className="[overflow-wrap:anywhere]">{email}</span>.{" "}
      <button type="submit" className={quiet}>
        Use another email
      </button>
    </form>
  );
}
