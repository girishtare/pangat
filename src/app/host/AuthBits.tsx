import Link from "next/link";
import type { ReactNode } from "react";
import { GoogleMark } from "../ui/kit";
import Logo from "../ui/Logo";
import { signInWithGoogle } from "./actions";

/**
 * The account pages' frame (sign in, create account, forgot password, choose a
 * password): phone-first single column, the logo centred at the top, one card
 * with the title and form, and a secondary line below the card.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  below,
  tab,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  below?: ReactNode;
  /** Shows the "Sign in | Create account" switch with this one chosen. */
  tab?: "login" | "signup";
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[28rem] flex-col px-4 pb-10 pt-8 sm:pt-12">
      <Link href="/" className="mx-auto rounded-lg" aria-label="Pangat home">
        <Logo decorative className="h-12 sm:h-14" />
      </Link>
      <div className="card mt-6 p-5 sm:p-7">
        {tab && (
          <nav aria-label="Account" className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-sand-soft p-1">
            {(
              [
                ["login", "/host/login", "Sign in"],
                ["signup", "/host/signup", "Create account"],
              ] as const
            ).map(([key, href, label]) => (
              <Link
                key={key}
                href={href}
                aria-current={tab === key ? "page" : undefined}
                className={`flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold ${
                  tab === key ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <h1 className="font-display text-[1.5rem] leading-tight text-ink sm:text-[1.625rem]">{title}</h1>
        {subtitle && <div className="mt-1.5 text-ink-soft">{subtitle}</div>}
        <div className="mt-5">{children}</div>
      </div>
      {below && <div className="mt-6 text-center">{below}</div>}
    </main>
  );
}

/** A short notice inside the card (demo mode, a link that didn't work). */
export function AuthNote({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`mb-4 rounded-xl border px-4 py-3 ${tone === "error" ? "border-danger/30 bg-danger-soft text-danger-ink" : "border-haldi bg-haldi-soft text-ink"}`}
    >
      {children}
    </p>
  );
}

/**
 * "Continue with Google", styled to Google's sign-in button guidelines (light
 * theme: white, #747775 outline, #1F1F1F text, the standard four-colour G).
 * A plain form post, so it works without JavaScript.
 */
export function GoogleButton() {
  return (
    <form action={signInWithGoogle}>
      <button
        type="submit"
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-5 text-[0.9375rem] font-semibold text-[#1F1F1F] transition-colors hover:bg-[#F8F8F8]"
      >
        <GoogleMark />
        Continue with Google
      </button>
    </form>
  );
}

export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-sm text-ink-soft">
      <span className="h-px flex-1 bg-line" />
      or with email
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export const LINK_ERRORS: Record<string, string> = {
  link: "That link has expired or was already used. Sign in, or ask for a new link.",
  google: "Google sign-in didn't work. Please try again, or use your email.",
  unavailable: "Sign-in isn't available right now. Please try again shortly.",
};
