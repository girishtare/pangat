import { Check, ExternalLink, Pencil } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppEvent, AppFamily } from "@lib/appApi";
import { useEvent, web } from "./api";
import { AddFamily, EditFamily } from "./EditFamily";
import Family from "./Family";
import GuestEvent, { Coming, GuestCosts } from "./GuestEvent";
import HostGuests from "./HostGuests";
import HostHome from "./HostHome";
import { CostDetail, HostMoney, WeddingDetail } from "./Money";
import { usePhoneBack } from "./phoneBack";
import { OwnReply, ReplyFor } from "./Reply";
import { Head, Nothing, Stale, Tabs, Updated } from "./ui";

/** A page opened from a tab, or from another: a family, an expense, or a form. Forms hold what they started from. */
export type Detail = { is: "family" | "expense"; id: string } | { is: "add" | "reply" } | { is: "edit" | "reply-for"; f: AppFamily };
type Tab = "home" | "guests" | "money";

export default function EventPages({ slug, name, back }: { slug: string; name: string; back: () => void }) {
  const from = useEvent(slug);
  const e = from.data?.event;
  const [tab, setTab] = useState<Tab>("home");
  const [stack, setStack] = useState<Detail[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const detail = stack[stack.length - 1] ?? null;
  const top = useRef(0);

  const open = (d: Detail) => {
    if (!detail) top.current = window.scrollY;
    setSaid(null);
    setStack((all) => [...all, d]);
  };
  const close = () => (setSaid(null), setStack((all) => all.slice(0, -1)));
  useLayoutEffect(() => {
    // Newer browser engines return a promise here, which React would take for a clean-up function.
    window.scrollTo(0, detail ? 0 : top.current);
  }, [detail]);
  usePhoneBack(close, detail !== null);

  /** The event as a change left it; without one, ask again. */
  const put = (event: AppEvent | null | undefined) => (event ? from.put({ event }) : from.again());
  /** Saved: back to the page the form was opened from, or `steps` pages. */
  const done = (event: AppEvent | null, text: string, steps = 1) => {
    put(event);
    setStack((all) => all.slice(0, -steps));
    setSaid(text);
  };

  const pick = (t: Tab) => {
    top.current = 0;
    setSaid(null);
    setTab(t);
    window.scrollTo(0, 0);
  };

  // What was open may be gone after an update.
  const family = e?.as === "host" && detail?.is === "family" ? e.families.find((f) => f.id === detail.id) : undefined;
  const shared = e?.as === "guest" ? e.costs?.book : e?.costs?.is === "shared" ? e.costs.book : undefined;
  const expense = detail?.is === "expense" ? shared?.expenses.find((x) => x.id === detail.id) : undefined;
  const wedding = detail?.is === "expense" && e?.as === "host" && e.costs?.is === "wedding" ? e.costs.expenses.find((x) => x.id === detail.id) : undefined;
  const lost = !!e && (detail?.is === "family" || detail?.is === "expense") && !family && !expense && !wedding;
  useEffect(() => {
    if (lost) setStack((all) => all.slice(0, -1));
  }, [lost]);

  const form =
    !e || !detail ? null : detail.is === "add" && e.as === "host" ? (
      <AddFamily e={e} back={close} put={put} done={done} />
    ) : detail.is === "edit" && e.as === "host" ? (
      <EditFamily e={e} f={detail.f} back={close} put={put} done={done} />
    ) : detail.is === "reply-for" && e.as === "host" ? (
      <ReplyFor e={e} f={detail.f} back={close} put={put} done={done} />
    ) : detail.is === "reply" && e.as === "guest" ? (
      <OwnReply e={e} back={close} put={put} done={done} />
    ) : null;
  const saidLine = said && (
    <p className="note good" role="status">
      <Check size={20} aria-hidden /> {said}
    </p>
  );

  const inDetail =
    form ??
    (e && (family || expense || wedding) ? (
      <div className="page">
        <Head
          title={(family ?? { name: (expense ?? wedding)!.title }).name}
          back={close}
          right={
            family?.form && (
              <button type="button" className="icon" aria-label="Edit details" onClick={() => open({ is: "edit", f: family })}>
                <Pencil size={24} aria-hidden />
              </button>
            )
          }
        />
        <main>
          {saidLine}
          <Stale from={from} />
          {family && e.as === "host" && <Family e={e} f={family} open={open} openMoney={() => (setStack([]), pick("money"))} />}
          {expense && shared && <CostDetail book={shared} x={expense} me={e.as === "guest" ? (e.costs?.me ?? null) : (shared.people.find((p) => p.host)?.id ?? null)} hostName={e.as === "guest" ? e.hostName : "You"} />}
          {wedding && e.as === "host" && <WeddingDetail x={wedding} functions={e.functions} />}
        </main>
      </div>
    ) : null);

  const tabs: [Tab, string][] = !e
    ? []
    : e.as === "host"
      ? [["home", "Home"], ["guests", "Guests"], ...(e.costs ? [["money", "Money"] as [Tab, string]] : [])]
      : [["home", "Event"], ...(e.coming ? [["guests", "Who’s coming"] as [Tab, string]] : []), ...(e.costs ? [["money", "Costs"] as [Tab, string]] : [])];
  const now = tabs.some(([t]) => t === tab) ? tab : "home";
  const page = now === "money" ? "expenses" : now === "guests" ? "guests" : "";
  const url = e && web(e.as === "host" ? `/host/e/${slug}${page && `/${page}`}` : `/e/${slug}${now === "money" ? "/costs" : page && `/${page}`}`);

  return (
    <>
      {inDetail}
      {/* Kept while a family or an expense is open, so Back finds the same list, search and place. */}
      <div className="page" hidden={!!inDetail}>
        <Head
          title={e?.name ?? name}
          back={back}
          right={
            url && (
              <a className="icon" href={url} aria-label="Open this page on the website">
                <ExternalLink size={24} aria-hidden />
              </a>
            )
          }
          tabs={tabs.length > 1 && <Tabs items={tabs} current={now} pick={pick} />}
        />
        <main>
          {!detail && saidLine}
          <Stale from={from} />
          {!e && <Nothing from={from} />}
          {e?.as === "host" && now === "home" && <HostHome e={e} open={open} pick={pick} />}
          {e?.as === "host" && now === "guests" && <HostGuests e={e} open={open} />}
          {e?.as === "host" && now === "money" && <HostMoney e={e} open={open} />}
          {e?.as === "guest" && now === "home" && <GuestEvent e={e} open={open} />}
          {e?.as === "guest" && now === "guests" && <Coming e={e} />}
          {e?.as === "guest" && now === "money" && <GuestCosts e={e} open={open} />}
          {e && url && (
            <p className="small soft">
              {e.as === "host" && e.edit ? "For invitations, expenses and settings" : "To add or change something else"}, <a href={url} style={{ textDecoration: "underline", color: "var(--pri)" }}>open this page on the website</a>.
            </p>
          )}
          <Updated from={from} />
        </main>
      </div>
    </>
  );
}
