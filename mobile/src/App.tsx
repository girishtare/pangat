import { App as Phone } from "@capacitor/app";
import { CalendarDays, CircleUser } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { dropEvent, signedInAs, whenSignedOut } from "./api";
import Account from "./Account";
import EventPages from "./EventPages";
import Events from "./Events";
import NewEvent from "./NewEvent";
import { usePhoneBack } from "./phoneBack";
import SignIn from "./SignIn";

export type Screen = { is: "events"; said?: string } | { is: "new" } | { is: "account" } | { is: "event"; slug: string; name: string };
type Placed = Screen & { y?: number };

export default function App() {
  const [who, setWho] = useState(signedInAs);
  const [why, setWhy] = useState<string | null>(null);
  const [stack, setStack] = useState<Placed[]>([{ is: "events" }]);
  const top = stack[stack.length - 1];

  useEffect(() => {
    whenSignedOut((reason) => {
      setWhy(reason);
      setWho(null);
      setStack([{ is: "events" }]);
    });
  }, []);

  const open = (s: Screen) => setStack((all) => [...all.slice(0, -1), { ...all[all.length - 1], y: window.scrollY }, s]);
  const back = () => setStack((all) => (all.length > 1 ? all.slice(0, -1) : all));
  // Each page keeps its place for when they come back to it.
  useLayoutEffect(() => {
    // Newer browser engines return a promise here, which React would take for a clean-up function.
    window.scrollTo(0, top.y ?? 0);
  }, [top]);

  usePhoneBack(() => {
    if (stack.length > 1) back();
    else Phone.exitApp();
  });

  if (!who) return <SignIn why={why} done={() => (setWhy(null), setWho(signedInAs()))} />;
  if (top.is === "event") return <EventPages key={top.slug} slug={top.slug} name={top.name} back={back} gone={(name) => (dropEvent(top.slug), setStack([{ is: "events", said: `Deleted ${name}.` }]))} />;
  // Back from the new event goes to the list, not to the form.
  if (top.is === "new") return <NewEvent back={back} made={(slug, name) => setStack([{ is: "events" }, { is: "event", slug, name }])} />;

  return (
    <div className={`page ${top.is}`}>
      {top.is === "events" ? <Events open={open} said={top.said} /> : <Account email={who} />}
      <nav className="nav" aria-label="Main">
        {(
          [
            ["events", "Events", CalendarDays],
            ["account", "Account", CircleUser],
          ] as const
        ).map(([is, label, Icon]) => (
          // Events is always underneath, so the phone's back goes there from Account.
          <button key={is} type="button" aria-current={top.is === is ? "page" : undefined} onClick={() => setStack(is === "events" ? [{ is }] : [{ is: "events" }, { is }])}>
            <span>
              <Icon size={24} aria-hidden />
            </span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
