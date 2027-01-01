import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { AppHostEvent } from "@lib/appApi";
import type { Detail } from "./EventPages";
import { asksVeg, invitedLine, replyOf, type State } from "./families";
import { Avatar, Chips, n, Row } from "./ui";

export default function HostGuests({ e, open }: { e: AppHostEvent; open: (d: Detail) => void }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | State>("all");
  const rows = useMemo(() => e.families.map((f) => ({ f, r: replyOf(e, f) })), [e]);
  const veg = asksVeg(e);
  const text = q.trim().toLowerCase();
  const digits = text.replace(/\D/g, "");
  const found = rows.filter(({ f }) => !text || [f.name, f.place, f.label].some((x) => x?.toLowerCase().includes(text)) || (digits.length > 2 && !!f.mobile?.includes(digits)));
  const list = found.filter(({ r }) => show === "all" || r.state === show);
  const count = (s: State) => found.filter(({ r }) => r.state === s).length;
  const search = (words: string) => {
    setQ(words);
    // From the top of the new list, with the search box in view.
    window.scrollTo(0, 0);
  };
  return (
    <>
      <label className="find">
        <Search size={24} aria-hidden />
        <span className="sr">Search guests</span>
        <input type="search" placeholder="Search guests" value={q} onChange={(x) => search(x.target.value)} />
      </label>
      <Chips
        label="Show"
        items={[
          ["all", `All ${n(found.length)}`],
          ["coming", `Coming ${n(count("coming"))}`],
          ["waiting", `Waiting ${n(count("waiting"))}`],
          ["no", `Can’t come ${n(count("no"))}`],
        ]}
        current={show}
        pick={setShow}
      />
      {list.length ? (
        <div className="card">
          {list.map(({ f, r }) => (
            <Row
              key={f.id}
              lead={<Avatar name={f.name} on={r.state === "coming"} />}
              title={f.name}
              sub={[f.label, r.state === "coming" ? [r.when, veg && (r.nonveg ? `${n(r.nonveg)} non-veg` : "all veg")].filter(Boolean).join(", ") : r.state === "waiting" ? (r.partly ? "Replied in part" : invitedLine(f)) : null, f.place].filter(Boolean).join(" · ")}
              end={r.state === "coming" ? <b className="num">{n(r.heads)}</b> : r.state === "waiting" ? <span className="badge warn">Waiting</span> : <span className="small soft">Can’t come</span>}
              onClick={() => open({ is: "family", id: f.id })}
            />
          ))}
        </div>
      ) : (
        <p className="soft">{e.families.length ? "No family matches that." : "Nobody on the list yet."}</p>
      )}
      {e.edit && (
        <>
          <div className="fab-space" />
          <button type="button" className="fab" onClick={() => open({ is: "add" })}>
            <Plus size={24} aria-hidden /> Add a family
          </button>
        </>
      )}
    </>
  );
}
