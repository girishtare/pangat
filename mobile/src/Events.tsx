import { Check, Plus } from "lucide-react";
import { KIND_NAME } from "@lib/newEvent";
import app from "../app.config.json";
import { useEvents } from "./api";
import type { Screen } from "./App";
import { Head, Nothing, Stale, Updated } from "./ui";

export default function Events({ open, said }: { open: (s: Screen) => void; said?: string }) {
  const from = useEvents();
  const d = from.data;
  return (
    <>
      <Head title="Your events" />
      <main>
        {said && (
          <p className="note good" role="status">
            <Check size={20} aria-hidden /> {said}
          </p>
        )}
        <Stale from={from} />
        {d && d.minApp > app.versionCode && <p className="note" role="status">There’s a newer version of this app. Please install it: some of what you see here may be wrong.</p>}
        {!d && <Nothing from={from} />}
        {d?.events.length === 0 && (
          <div className="card pad">
            <p style={{ fontWeight: 500 }}>No events yet</p>
            <p className="soft">
              Invited to something? Open the link you were sent, or ask the host to save <b>{d.email}</b> as your email. The event then shows here.
            </p>
          </div>
        )}
        {d && d.events.length > 0 && (
          <ul className="sect" style={{ gap: 12 }}>
            {d.events.map((e) => (
              <li key={`${e.as}-${e.slug}`}>
                <button type="button" className="card pad" style={{ width: "100%" }} onClick={() => open({ is: "event", slug: e.slug, name: e.name })}>
                  <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 8px", alignItems: "center" }}>
                    <span className="small soft">{[e.when, KIND_NAME[e.kind]].filter(Boolean).join(" · ")}</span>
                    <span className={`badge ${e.as === "host" ? "green" : "warn"}`}>{e.badge}</span>
                  </span>
                  <span style={{ display: "block", fontSize: "1.375rem", lineHeight: "1.75rem", padding: "4px 0" }}>{e.name}</span>
                  {e.line && <span className={`small ${e.line.owes ? "owes" : "gets"}`}>{e.line.text}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {d && (
          <p>
            <button type="button" className="btn line wide" onClick={() => open({ is: "new" })}>
              <Plus size={20} aria-hidden /> Create an event
            </button>
          </p>
        )}
        <Updated from={from} />
      </main>
    </>
  );
}
