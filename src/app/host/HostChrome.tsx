import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LayoutList, LogOut, ShieldAlert } from "lucide-react";
import { SecondLangProvider } from "../ui/SecondLang";
import type { HostContext, HostGate } from "@/lib/host";
import { pageShown } from "@/lib/pages";
import { scopeLabel } from "@/lib/sides";
import { tripRange } from "@/lib/trip";
import { shortDay } from "@/lib/when";
import { Wordmark } from "../ui/kit";
import MobileNav from "../ui/MobileNav";
import { NavPending } from "../ui/NavPending";
import { NavIcon, type NavItem, type NavKey } from "../ui/navIcons";
import { signOut } from "./actions";
import Logo from "../ui/Logo";

export function SignOutButton({ compact = false, variant = "button" }: { compact?: boolean; variant?: "button" | "rail" | "text" }) {
  if (variant === "text") {
    return (
      <form action={signOut}>
        <button type="submit" className="inline-flex min-h-11 items-center px-1 font-bold text-kumkum hover:text-kumkum-dark hover:underline">
          Sign out
        </button>
      </form>
    );
  }
  if (variant === "rail") {
    return (
      <form action={signOut}>
        <button type="submit" className="flex min-h-12 w-full items-center gap-3 rounded-xl px-1.5 font-semibold text-kumkum hover:bg-paper">
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </form>
    );
  }
  return (
    <form action={signOut}>
      <button type="submit" className={`btn btn-quiet ${compact ? "btn-sm" : ""}`}>
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign out
      </button>
    </form>
  );
}

/** "Co-owner · Bride's side" on a wedding; other kinds have no sides to name. */
function coOwnerLabel(host: HostContext): string {
  return host.event.kind === "wedding" ? `Co-owner · ${scopeLabel(host.side ?? "both")}` : "Co-owner";
}

function roleLabel(host: HostContext): string {
  return host.role === "owner" ? "Owner" : coOwnerLabel(host);
}

/** The pages grouped into the menu's places; a place with two or more pages shows them as tabs above the page. */
const PLACES: { label: string; pages: { key: NavKey; path: string; label: string; ownerOnly?: boolean }[] }[] = [
  { label: "Home", pages: [{ key: "dashboard", path: "", label: "Home" }] },
  {
    label: "Guests",
    pages: [
      { key: "guests", path: "/guests", label: "List" },
      { key: "whatsapp", path: "/whatsapp", label: "Invitations" },
      { key: "slips", path: "/slips", label: "Slips" },
    ],
  },
  { label: "Money", pages: [{ key: "expenses", path: "/expenses", label: "Expenses", ownerOnly: true }] },
  {
    label: "Plan",
    pages: [
      { key: "todo", path: "/todo", label: "To-do" },
      { key: "numbers", path: "/numbers", label: "Caterer numbers", ownerOnly: true },
    ],
  },
  {
    label: "Event settings",
    pages: [
      { key: "settings", path: "/settings", label: "Settings", ownerOnly: true },
      { key: "admin", path: "/admin", label: "Clear a reply", ownerOnly: true },
    ],
  },
];

/** The menu (one entry per place the host may see) and the tabs of the current place. */
function navigation(host: HostContext, current: NavKey): { places: NavItem[]; tabs: NavItem[] } {
  const base = `/host/e/${host.event.slug}`;
  const places: NavItem[] = [];
  let tabs: NavItem[] = [];
  for (const place of PLACES) {
    const pages = place.pages.filter((p) => (!p.ownerOnly || host.canManage) && pageShown(host.event, p.key));
    if (pages.length === 0) continue;
    const active = place.pages.some((p) => p.key === current);
    places.push({ key: pages[0].key, href: base + pages[0].path, label: place.label, icon: pages[0].key, active });
    if (active && pages.length > 1) {
      tabs = pages.map((p) => ({ key: p.key, href: base + p.path, label: p.label, icon: p.key, active: p.key === current }));
    }
  }
  return { places, tabs };
}

/** "You are the owner", or the co-owner's side. */
function roleLine(host: HostContext): string {
  return host.role === "owner" ? "You are the owner" : coOwnerLabel(host);
}

/**
 * Every page of one event: a rail on laptops; on phones a top bar and a tab bar
 * along the bottom. All are hidden when printing (slips).
 */
export function EventShell({ host, current, children }: { host: HostContext; current: NavKey; children: ReactNode }) {
  const { places, tabs } = navigation(host, current);
  const first = host.functions[0]?.startsAt;
  const date = host.event.kind === "trip" ? tripRange(host.functions.map((f) => f.startsAt)) : first ? shortDay(first) : null;
  const who = `${host.email} · ${roleLabel(host)}`;

  return (
    <SecondLangProvider code={host.event.secondLang}>
    <div className={`lg:grid lg:min-h-screen lg:grid-cols-[15rem_minmax(0,1fr)]${host.event.secondLang ? "" : " english-only"}`}>
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto border-r border-line bg-sand-soft px-4 py-5 lg:flex print:hidden">
        <Link href="/host?all=1" className="self-start rounded-lg px-2" aria-label="Pangat: all events">
          <Logo decorative className="h-10" />
        </Link>
        <nav aria-label="Event" className="mt-6">
          <ul className="grid gap-1">
            {places.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                    item.active ? "bg-kumkum text-white" : "text-ink-soft hover:bg-card hover:text-ink"
                  }`}
                >
                  <NavIcon name={item.icon} />
                  {item.label}
                  <NavPending className="ml-auto" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-3 border-t border-line pt-3">
          <Link href="/host?all=1" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-ink-soft hover:bg-card hover:text-ink">
            <LayoutList className="h-5 w-5 shrink-0" aria-hidden="true" />
            All events
          </Link>
        </div>
        <div className="mt-auto border-t border-line pt-4">
          <p className="mb-1 px-3 text-sm text-ink-soft [overflow-wrap:anywhere]">{who}</p>
          <SignOutButton variant="rail" />
        </div>
      </aside>

      <MobileNav eventName={host.event.name.en} eventDate={date} items={places} who={who} signOut={<SignOutButton variant="rail" />} />

      {/* Room under the page for the phone tab bar. */}
      <main id="main" className="min-w-0 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-14 lg:pt-6 print:p-0">
        {/* Up to 96rem (owner, 14 Nov: use big screens): laptops are unchanged (their content area is narrower than 72rem anyway);
            wide monitors get wider tables and a fourth dashboard card in the first row. */}
        <div className="mx-auto max-w-[96rem] print:max-w-none">
          {/* Which event this is, on one line above every page (laptops; phones have it in the top bar). */}
          <div className="mb-5 hidden min-w-0 items-baseline gap-x-2.5 overflow-hidden whitespace-nowrap border-b border-line pb-3 lg:flex print:hidden">
            <span className="truncate font-display text-lg leading-tight text-ink">{host.event.name.en}</span>
            {host.event.name.mr && (
              <>
                <span className="text-lg text-ink" aria-hidden="true">
                  ·
                </span>
                {/* Same size, colour and weight as the English name (the heading font falls through to Noto Sans Devanagari). */}
                <span lang={host.event.secondLang ?? "mr"} className="truncate font-display text-lg leading-tight text-ink">
                  {host.event.name.mr}
                </span>
              </>
            )}
            <span className="shrink-0 text-sm text-ink-soft">· {[date, roleLine(host)].filter(Boolean).join(" · ")}</span>
          </div>
          {tabs.length > 0 && (
            <nav aria-label="Section" className="mb-5 print:hidden">
              <ul className="flex w-full flex-wrap gap-1 rounded-xl border border-line bg-sand-soft p-1 sm:inline-flex sm:w-auto">
                {tabs.map((t) => (
                  <li key={t.href} className="flex-1 sm:flex-none">
                    <Link
                      href={t.href}
                      aria-current={t.active ? "page" : undefined}
                      className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-center text-sm font-semibold ${
                        t.active ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.12)]" : "text-ink-soft hover:text-ink"
                      }`}
                    >
                      {t.label}
                      <NavPending />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {children}
        </div>
      </main>
    </div>
    </SecondLangProvider>
  );
}

/** What to show when hostGate() says no. Redirects signed-out users to sign in. */
export function GateMessage({ gate, title }: { gate: Exclude<HostGate, { ok: true }>; title: string }) {
  if (gate.reason === "signed_out") redirect("/host/login");
  const text =
    gate.reason === "demo"
      ? "This page isn't available in demo mode."
      : gate.reason === "not_host"
        ? `You are signed in as ${gate.email}, but you are not a host of this event. Ask the person who set it up to add you.`
        : "Sign-in is not set up yet. Please try again later.";
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <Wordmark small />
      <div className="card mt-6 p-6">
        <ShieldAlert className="h-8 w-8 text-haldi-deep" aria-hidden="true" />
        <h1 className="mt-2 font-display text-[1.3125rem] text-kumkum">{title}</h1>
        <p className="mt-2 text-ink">{text}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="btn btn-secondary" href="/host?all=1">
            All events
          </Link>
          {gate.reason === "not_host" && <SignOutButton />}
        </div>
      </div>
    </main>
  );
}
