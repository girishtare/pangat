import { MapPin, Phone } from "lucide-react";
import type { AppGuestEvent } from "@lib/appApi";
import { mid, whenLine } from "@lib/friends";
import { displayPhone } from "@lib/outreach";
import { tripRange } from "@lib/trip";
import { shortDay, shortWhen } from "@lib/when";
import type { Detail } from "./EventPages";
import { Avatar, many, n, Row, safeUrl, Section } from "./ui";

export default function GuestEvent({ e, open }: { e: AppGuestEvent; open: (d: Detail) => void }) {
  const trip = e.kind === "trip";
  const parts = e.functions.map((f) => ({ name: trip ? shortDay(f.startsAt) : f.name, heads: e.reply.find((r) => r.functionId === f.id)?.heads ?? 0 }));
  const most = Math.max(0, ...parts.map((p) => p.heads));
  const nonveg = Math.max(0, ...e.reply.map((r) => r.nonveg));
  const at = e.functions.map((f) => f.startsAt);
  const venues = new Set(e.functions.map((f) => f.venue ?? ""));
  const one = venues.size === 1 ? e.functions[0] : null;
  const map = one && safeUrl(one.mapUrl);
  const replied = e.reply.length > 0;
  const closed = !!e.form && Date.now() > Date.parse(e.form.event.cutoffAt);
  const phone = e.form?.contactPhone;
  return (
    <>
      <section className={`hero${replied ? "" : " warn"}`}>
        <p>{[!at.length ? null : trip ? tripRange(at) : at.length === 1 ? shortWhen(at[0]) : shortDay(at[0]), `with ${mid(e.hostName)}`].filter(Boolean).join(", ")}</p>
        <h2>{!replied ? "You haven’t replied yet" : most ? (most === 1 ? "1 of you is coming" : `${n(most)} of you are coming`) : "You said you can’t come"}</h2>
        {most > 0 && <p>{[whenLine(parts, trip), e.functions.some((f) => f.catered) && (nonveg ? `${n(nonveg)} non-veg` : "all veg")].filter(Boolean).join(", ")}</p>}
        {closed && <p>Replies are now closed. For any change, please call {mid(e.hostName)}.</p>}
        <p style={{ paddingTop: 16 }}>
          {closed ? (
            phone && (
              <a className="btn card-btn" href={`tel:+${phone.replace(/\D/g, "")}`}>
                <Phone size={20} aria-hidden /> {displayPhone(phone)}
              </a>
            )
          ) : e.form ? (
            <button type="button" className={`btn ${replied ? "card-btn" : ""}`} onClick={() => open({ is: "reply" })}>
              {replied ? "Change our reply" : "Reply now"}
            </button>
          ) : (
            // Saved by an older version of the app.
            <a className={`btn ${replied ? "card-btn" : ""}`} href={e.replyUrl}>
              {replied ? "Change our reply" : "Reply now"}
            </a>
          )}
        </p>
      </section>

      {(e.functions.length > 1 || e.heads) && (
        <Section title={trip ? "Day by day" : "What’s on"}>
          <div className="card">
            {e.functions.map((f) => {
              const link = !one && safeUrl(f.mapUrl);
              return (
                <Row
                  key={f.id}
                  lead={<span className="badge day">{shortDay(f.startsAt).split(" ").slice(0, 2).join(" ")}</span>}
                  title={trip ? (f.plan ?? f.name) : f.name}
                  sub={[trip ? null : shortWhen(f.startsAt).split(" · ")[1], !one && f.venue, e.heads && many(e.heads[f.id] ?? 0, "person", "people")].filter(Boolean).join(" · ")}
                  end={link && <span className="gets">Map</span>}
                  href={link || undefined}
                />
              );
            })}
          </div>
        </Section>
      )}

      {(one?.venue || map) && (
        <Section title="Where">
          <div className="card">
            <Row lead={<MapPin size={24} aria-hidden />} title={one?.venue ?? "See the map"} end={map && <span className="gets">Map</span>} href={map || undefined} />
          </div>
        </Section>
      )}

      <Section title={`In your family, ${e.family.name}`}>
        <div className="card">
          {e.members.map((m, i) => (
            <Row key={i} lead={<Avatar name={m.name} on={!m.asking} />} title={m.you ? `${m.name} (you)` : m.name} sub={m.asking ? "Asking to join. Answer on the website." : "Signed in"} />
          ))}
        </div>
      </Section>
    </>
  );
}

export function Coming({ e }: { e: AppGuestEvent }) {
  const all = e.coming!;
  const yes = all.filter((f) => f.heads);
  const people = yes.reduce((s, f) => s + f.heads!, 0);
  const name = (f: { id: string; name: string }) => (f.id === e.family.id ? `${f.name} (you)` : f.name);
  return (
    <>
      <Section title={yes.length ? `${many(people, "person", "people")} from ${many(yes.length, "family", "families")}` : "Nobody has said yes yet"}>
        {yes.length > 0 && (
          <div className="card">
            {yes.map((f) => (
              <Row key={f.id} lead={<Avatar name={f.name} />} title={name(f)} sub={f.when} end={<b className="num">{n(f.heads!)}</b>} />
            ))}
          </div>
        )}
        <p className="small soft">{e.hostName} is hosting.</p>
      </Section>
      {(
        [
          ["Still to reply", all.filter((f) => f.heads === null)],
          ["Can’t come", all.filter((f) => f.heads === 0)],
        ] as const
      ).map(
        ([title, list]) =>
          list.length > 0 && (
            <Section key={title} title={title}>
              <div className="card">
                {list.map((f) => (
                  <Row key={f.id} low lead={<Avatar name={f.name} on={false} />} title={name(f)} />
                ))}
              </div>
            </Section>
          ),
      )}
      <p className="small soft">You see names and replies. Phone numbers and emails stay private.</p>
    </>
  );
}
