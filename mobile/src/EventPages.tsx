import { Check, ExternalLink, MessageCircle, Pencil, SlidersHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppChange, AppEvent, AppFamily } from "@lib/appApi";
import type { SharedExpense } from "@lib/sharedExpenses";
import { AskAdvance, Got } from "./Advance";
import { change, useEvent, web } from "./api";
import { CostForm } from "./CostForm";
import { AddFamily, EditFamily } from "./EditFamily";
import Family from "./Family";
import { GuestCosts, MyCost, Pay } from "./FriendCosts";
import GuestEvent, { Coming } from "./GuestEvent";
import HostGuests from "./HostGuests";
import HostHome from "./HostHome";
import { CostDetail, HostMoney, SumUp, WeddingDetail } from "./Money";
import { CoOwners, EditHost, InviteCoOwner, Members } from "./People";
import { usePhoneBack } from "./phoneBack";
import { OwnReply, ReplyFor } from "./Reply";
import { ClearReply, DeleteEvent, FunctionPage, Questions, settable, Settings, When } from "./Settings";
import { Out, Sharing } from "./Sharing";
import { Head, Leave, Nothing, Stale, Tabs, Updated } from "./ui";

/** A page opened from a tab, or from another: a family, an expense, or a form. Forms hold what they started from. */
export type Detail =
  | { is: "family" | "expense" | "sum" | "out" | "got"; id: string }
  | { is: "add" | "reply" | "sharers" | "ask" }
  | { is: "edit" | "reply-for"; f: AppFamily }
  | { is: "cost" | "my-cost"; x?: SharedExpense }
  | { is: "settings" | "when" | "questions" | "hosts" | "host-add" | "members" | "clear" | "delete-event" }
  | { is: "fn"; id?: string }
  | { is: "host"; id: string }
  | { is: "pay"; to: string; kind: "settle" | "advance" };

/** A change made with one tap, on the page itself. `said`: what to say once it is saved; null says nothing, "" says what the website answered, and without it only a failure is said. */
export interface Act {
  busy: boolean;
  run: (c: AppChange, said?: string | null) => Promise<void>;
}

type Tab = "home" | "guests" | "money";

const EditIcon = ({ label, go }: { label: string; go: () => void }) => (
  <button type="button" className="icon" aria-label={label} onClick={go}>
    <Pencil size={24} aria-hidden />
  </button>
);

export default function EventPages({ slug, name, back, gone }: { slug: string; name: string; back: () => void; gone: (name: string) => void }) {
  const from = useEvent(slug);
  const e = from.data?.event;
  const [tab, setTab] = useState<Tab>("home");
  const [stack, setStack] = useState<Detail[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  /** With what was said: a WhatsApp message to send. */
  const [send, setSend] = useState<string | undefined>();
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
  /** Something was typed or ticked in the open form: ask before it goes. */
  const typed = useRef(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    typed.current = false;
    setLeaving(false);
  }, [detail]);
  const leave = () => (typed.current ? setLeaving(true) : close());
  usePhoneBack(leave, detail !== null);
  usePhoneBack(() => setLeaving(false), leaving);

  /** The event as a change left it; without one, ask again. */
  const put = (event: AppEvent | null | undefined) => (event ? from.put({ event }) : from.again());
  /** Saved: back to the page the form was opened from, or `steps` pages. */
  const done = (event: AppEvent | null, text: string, steps = 1, link?: string) => {
    put(event);
    setStack((all) => all.slice(0, -steps));
    // What was saved is said at the top of the page.
    if (stack.length <= steps) top.current = 0;
    setSaid(text);
    setSend(link);
  };

  const [busy, setBusy] = useState(false);
  /** Beside the button that was tapped, so at the foot of the screen. */
  const [snack, setSnack] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => {
    if (!snack || snack.bad) return;
    const t = setTimeout(() => setSnack(null), 8000);
    return () => clearTimeout(t);
  }, [snack]);
  useEffect(() => setSnack(null), [detail, tab]);
  const act: Act = {
    busy,
    run: async (c, text) => {
      setBusy(true);
      setSnack(null);
      setSaid(null);
      const r = await change(slug, c);
      setBusy(false);
      // No clear answer: look at what the website has now.
      if (r.ok || r.changed) put(r.event);
      else if (r.lost) from.again();
      if (text !== null && !(r.ok && text === undefined)) setSnack(r.ok ? { text: text || (r.message ?? "Saved."), bad: false } : { text: r.error, bad: true });
    },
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
  const person = detail?.is === "sum" ? shared?.people.find((x) => x.id === detail.id) : undefined;
  const own = settable(e);
  const host = detail?.is === "host" ? own?.settings.hosts.find((h) => h.id === detail.id) : undefined;
  const noPage =
    (detail?.is === "host" && !host) || (detail?.is === "fn" && !!detail.id && !own?.settings.functions.some((f) => f.id === detail.id)) || (!!detail && ["settings", "when", "questions", "hosts", "host-add", "members", "clear", "delete-event"].includes(detail.is) && !own);
  const lost = (!!e && noPage) || (!!e && (detail?.is === "family" || detail?.is === "expense" || detail?.is === "sum") && !family && !expense && !wedding && !person);
  useEffect(() => {
    if (lost) setStack((all) => all.slice(0, -1));
  }, [lost]);

  const form =
    !e || !detail ? null : own && detail.is === "when" ? (
      <When e={own} back={leave} put={put} done={done} />
    ) : own && detail.is === "fn" && !noPage ? (
      <FunctionPage e={own} id={detail.id} back={leave} put={put} done={done} />
    ) : own && detail.is === "questions" ? (
      <Questions e={own} back={leave} put={put} done={done} />
    ) : own && detail.is === "host-add" ? (
      <InviteCoOwner e={own} back={leave} put={put} done={done} />
    ) : own && host ? (
      <EditHost e={own} h={host} back={leave} put={put} done={done} />
    ) : detail.is === "add" && e.as === "host" ? (
      <AddFamily e={e} back={leave} put={put} done={done} />
    ) : detail.is === "edit" && e.as === "host" ? (
      <EditFamily e={e} f={detail.f} back={leave} put={put} done={done} />
    ) : detail.is === "reply-for" && e.as === "host" ? (
      <ReplyFor e={e} f={detail.f} back={leave} put={put} done={done} />
    ) : detail.is === "reply" && e.as === "guest" ? (
      <OwnReply e={e} back={leave} put={put} done={done} />
    ) : detail.is === "my-cost" && e.as === "guest" && e.costs ? (
      <MyCost e={e} x={detail.x} back={leave} put={put} done={done} />
    ) : detail.is === "pay" && e.as === "guest" && e.costs ? (
      <Pay e={e} to={detail.to} kind={detail.kind} back={leave} put={put} done={done} />
    ) : e.as === "host" && e.costs?.is === "shared" && e.costs.edit ? (
      detail.is === "cost" ? (
        <CostForm e={e} x={detail.x} back={leave} put={put} done={done} />
      ) : detail.is === "sharers" ? (
        <Sharing e={e} back={leave} put={put} done={done} open={open} />
      ) : detail.is === "out" ? (
        <Out e={e} id={detail.id} back={leave} put={put} done={done} />
      ) : detail.is === "ask" ? (
        <AskAdvance e={e} back={leave} put={put} done={done} />
      ) : detail.is === "got" ? (
        <Got e={e} id={detail.id} back={leave} put={put} done={done} />
      ) : null
    ) : null;
  const saidLine = said && (
    <p className="note good" role="status">
      <Check size={20} aria-hidden /> {said}
    </p>
  );
  const snackLine = snack && (
    <p className={`snack${snack.bad ? " bad" : ""}`} role={snack.bad ? "alert" : "status"}>
      {snack.text}
    </p>
  );

  /** Event settings and the pages under it that aren't one form. */
  const [title, page] =
    !own || !detail ? [] : detail.is === "settings" ? (["Event settings", <Settings e={own} open={open} act={act} />] as const)
    : detail.is === "hosts" ? (["Co-owners", <CoOwners e={own} open={open} />] as const)
    : detail.is === "members" && own.settings.friends ? (["Who has signed in", <Members e={own} act={act} />] as const)
    : detail.is === "clear" ? (["Clear a reply", <ClearReply e={own} act={act} />] as const)
    : detail.is === "delete-event" ? (["Delete this event", <DeleteEvent e={own} gone={() => gone(own.name)} invite={() => setStack([{ is: "settings" }, { is: "hosts" }])} />] as const)
    : [];

  const inDetail =
    (form && (
      <div style={{ display: "contents" }} onChange={() => (typed.current = true)}>
        {form}
        {leaving && <Leave stay={() => setLeaving(false)} go={close} />}
      </div>
    )) ??
    (page ? (
      <div className="page">
        <Head title={title!} back={close} />
        <main>
          {saidLine}
          {said && send && (
            <p>
              <a className="btn tonal" href={send}>
                <MessageCircle size={20} aria-hidden /> Tell them on WhatsApp
              </a>
            </p>
          )}
          <Stale from={from} />
          {page}
          {snackLine}
        </main>
      </div>
    ) : null) ??
    (e && (family || expense || wedding || person) ? (
      <div className="page">
        <Head
          title={(family ?? person)?.name ?? (expense ?? wedding)!.title}
          back={close}
          right={
            family?.form ? (
              <EditIcon label="Edit details" go={() => open({ is: "edit", f: family })} />
            ) : expense && e.as === "host" && e.costs?.is === "shared" && e.costs.edit ? (
              <EditIcon label="Edit expense" go={() => open({ is: "cost", x: expense })} />
            ) : null
          }
        />
        <main>
          {saidLine}
          <Stale from={from} />
          {family && e.as === "host" && <Family e={e} f={family} open={open} openMoney={() => (setStack([]), pick("money"))} />}
          {expense && shared && <CostDetail e={e} book={shared} x={expense} open={open} put={put} done={done} />}
          {person && shared && <SumUp book={shared} id={person.id} />}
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
  const path = now === "money" ? "expenses" : now === "guests" ? "guests" : "";
  const url = e && web(e.as === "host" ? `/host/e/${slug}${path && `/${path}`}` : `/e/${slug}${now === "money" ? "/costs" : path && `/${path}`}`);

  return (
    <>
      {inDetail}
      {/* Kept while a family or an expense is open, so Back finds the same list, search and place. */}
      <div className="page" hidden={!!inDetail}>
        <Head
          title={e?.name ?? name}
          back={back}
          right={
            own ? (
              <button type="button" className="icon" aria-label="Event settings" onClick={() => open({ is: "settings" })}>
                <SlidersHorizontal size={24} aria-hidden />
              </button>
            ) : url && (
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
          {e?.as === "host" && now === "money" && <HostMoney e={e} open={open} act={act} />}
          {e?.as === "guest" && now === "home" && <GuestEvent e={e} open={open} />}
          {e?.as === "guest" && now === "guests" && <Coming e={e} />}
          {e?.as === "guest" && now === "money" && <GuestCosts e={e} open={open} act={act} />}
          {!detail && snackLine}
          {e && url && (
            <p className="small soft">
              {e.as === "host" && e.edit ? "For invitations and Excel files" : "To add or change something else"}, <a href={url} style={{ textDecoration: "underline", color: "var(--pri)" }}>open this page on the website</a>.
            </p>
          )}
          <Updated from={from} />
        </main>
      </div>
    </>
  );
}
