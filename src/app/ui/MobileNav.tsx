"use client";

import Link from "next/link";
import { NavPending } from "./NavPending";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutList, Menu, X } from "lucide-react";
import { NavIcon, type NavItem } from "./navIcons";

/**
 * Phone and tablet: a top bar with the event name and a button for the account
 * (all events, sign out), and the menu's places in a tab bar along the bottom.
 */
export default function MobileNav({
  eventName,
  eventDate,
  items,
  who,
  signOut,
}: {
  eventName: string;
  eventDate: string | null;
  items: NavItem[];
  who: string;
  signOut: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  // Event settings is a small icon at the top; the other places are tabs.
  const settings = items.find((i) => i.key === "settings");
  const places = items.filter((i) => i !== settings);
  const iconButton = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl";

  return (
    <>
      <div className="sticky top-0 z-30 border-b border-line bg-card lg:hidden print:hidden">
        <div className="flex items-center gap-2 px-4 py-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-lg leading-[1.25] text-ink">{eventName}</div>
            {eventDate && <div className="truncate text-[0.8125rem] text-ink-soft">{eventDate}</div>}
          </div>
          {settings && (
            <Link
              href={settings.href}
              aria-label={settings.label}
              aria-current={settings.active ? "page" : undefined}
              className={`${iconButton} ${settings.active ? "bg-kumkum text-white" : "text-ink hover:bg-paper-deep"}`}
            >
              <NavIcon name={settings.icon} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="account-menu"
            aria-label={open ? "Close menu" : "All events and sign out"}
            className={`${iconButton} text-ink hover:bg-paper-deep`}
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        {open && (
          <nav id="account-menu" aria-label="Account" className="border-t border-line bg-card px-4 pb-3 pt-2 shadow-lg">
            <Link href="/host?all=1" className="flex min-h-12 items-center gap-3 rounded-xl px-1.5 font-semibold text-ink hover:bg-paper">
              <LayoutList className="h-5 w-5 shrink-0" aria-hidden="true" />
              All events
            </Link>
            <p className="px-1.5 pt-2 text-sm text-ink-soft [overflow-wrap:anywhere]">{who}</p>
            {signOut}
          </nav>
        )}
      </div>
      <nav aria-label="Event" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card lg:hidden print:hidden">
        <ul className="grid auto-cols-fr grid-flow-col gap-1 px-2 py-1.5">
          {places.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${
                  item.active ? "bg-kumkum-soft text-kumkum" : "text-ink-soft"
                }`}
              >
                <NavIcon name={item.icon} />
                <span className="flex items-center gap-1">
                  {item.label}
                  <NavPending />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
