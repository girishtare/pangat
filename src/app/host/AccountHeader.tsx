import Link from "next/link";
import Logo from "../ui/Logo";
import { NavPending } from "../ui/NavPending";
import { SignOutButton } from "./HostChrome";

const TABS = [
  { key: "events", href: "/host?all=1", label: "Events" },
  { key: "contacts", href: "/host/contacts", label: "Contacts" },
] as const;

/** The bar above the pages that belong to the person, not to one event. */
export default function AccountHeader({ current, email }: { current: (typeof TABS)[number]["key"]; email: string }) {
  return (
    <header className="border-b border-line bg-sand-soft">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-7 gap-y-2 px-4 py-2.5 sm:px-6">
        <Logo className="h-9 sm:h-10" />
        {/* Phones: a row of its own under the logo. */}
        <nav aria-label="Your account" className="order-last w-full sm:order-none sm:w-auto">
          <ul className="flex gap-1 rounded-xl border border-line bg-paper-deep p-1">
            {TABS.map((t) => (
              <li key={t.key} className="flex-1 sm:flex-none">
                <Link
                  href={t.href}
                  aria-current={t.key === current ? "page" : undefined}
                  className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-[18px] text-sm font-semibold ${
                    t.key === current ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  {t.label}
                  <NavPending />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-3 text-sm">
          <span className="min-w-0 truncate text-ink-soft">{email}</span>
          <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
          <SignOutButton variant="text" />
        </div>
      </div>
    </header>
  );
}
