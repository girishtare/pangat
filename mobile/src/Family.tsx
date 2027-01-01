import { ChevronRight, Link2, Mail, MapPin, MessageCircle, Phone, StickyNote, Users, Wallet } from "lucide-react";
import { useState } from "react";
import type { AppFamily, AppHostEvent } from "@lib/appApi";
import { formatRupees as rs } from "@lib/expenses";
import { displayPhone } from "@lib/outreach";
import { balances, chatLink } from "@lib/sharedExpenses";
import type { ResponseRecord } from "@lib/types";
import { shortStamp } from "@lib/when";
import type { Detail } from "./EventPages";
import { asksVeg, invitedLine, replyOf } from "./families";
import { many, n, Row, Section } from "./ui";

export default function Family({ e, f, open, openMoney }: { e: AppHostEvent; f: AppFamily; open: (d: Detail) => void; openMoney: () => void }) {
  const r = replyOf(e, f);
  const veg = asksVeg(e);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const book = e.costs?.is === "shared" && e.costs.book.splitting && !e.costs.advances ? e.costs.book : null;
  const person = book?.people.find((p) => p.householdId === f.id);
  const money = person && balances(book!).get(person.id);
  const last = f.replies?.reduce<ResponseRecord | null>((a, b) => (a && a.updatedAt > b.updatedAt ? a : b), null);
  return (
    <>
      <section className="card pad">
        {last && <p className="small soft">{`Reply, ${shortStamp(last.updatedAt)}${last.source === "on_behalf" ? ", entered by a host" : ""}`}</p>}
        <p style={{ fontSize: "1.375rem", lineHeight: "1.75rem" }}>{r.state === "coming" ? `${n(r.heads)} coming` : r.state === "no" ? "Can’t come" : "No reply yet"}</p>
        <p className="soft">
          {r.state === "coming" ? [veg && (r.nonveg ? `${n(r.nonveg)} non-veg` : "All veg"), r.partly && "one answer still missing"].filter(Boolean).join(", ") : r.state === "waiting" ? (r.partly ? "Replied in part" : invitedLine(f)) : null}
        </p>
        {r.facts.length > 1 && r.state !== "no" && (
          <ul style={{ paddingTop: 8 }}>
            {r.facts.map((x) => (
              <li key={x.functionId} className="small" style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "4px 0" }}>
                <span>{e.functions.find((fn) => fn.id === x.functionId)?.name}</span>
                <span className="soft num">{x.status === "pending" ? "No answer yet" : x.heads ? many(x.heads, "person", "people") : "Not coming"}</span>
              </li>
            ))}
          </ul>
        )}
        {f.form && f.functionIds.length > 0 && (
          <p style={{ paddingTop: 16 }}>
            <button type="button" className="btn line" onClick={() => open({ is: "reply-for", f })}>
              {f.replies?.length ? "Change their reply" : "Enter their reply"}
            </button>
          </p>
        )}
      </section>

      <div className="acts">
        {f.mobile && (
          <>
            <a className="btn tonal" href={`tel:+${f.mobile.replace(/\D/g, "")}`}>
              <Phone size={20} aria-hidden /> Call
            </a>
            <a className="btn tonal" href={chatLink(f.mobile, "")}>
              <MessageCircle size={20} aria-hidden /> WhatsApp
            </a>
          </>
        )}
        <button
          type="button"
          className="btn tonal"
          onClick={() =>
            navigator.clipboard.writeText(f.link).then(
              () => setCopied("yes"),
              () => setCopied("no"),
            )
          }
        >
          <Link2 size={20} aria-hidden /> Copy link
        </button>
      </div>
      {copied && <p role="status" className="small">{copied === "yes" ? "Copied. This link is for this family only: they reply there, with no sign-in." : `It couldn’t be copied. The link is ${f.link}`}</p>}

      <Section title="Details">
        <div className="card">
          <Row lead={<Phone size={24} aria-hidden />} title={displayPhone(f.mobile) ?? "No mobile saved"} sub="Mobile" />
          {f.emails.length > 0 && <Row lead={<Mail size={24} aria-hidden />} title={f.emails.join(", ")} sub="Email" />}
          {f.count !== null && <Row lead={<Users size={24} aria-hidden />} title={n(f.count)} sub="Guest count" />}
          {(f.place || f.label) && <Row lead={<MapPin size={24} aria-hidden />} title={[f.place, f.label].filter(Boolean).join(" · ")} sub={f.place ? "Location" : e.kind === "wedding" ? "Side" : "Group"} />}
          {f.notes && <Row lead={<StickyNote size={24} aria-hidden />} title={f.notes} sub="Notes" />}
        </div>
      </Section>

      {money && (
        <Section title="Costs">
          <div className="card">
            <Row
              lead={<Wallet size={24} aria-hidden />}
              title={money.balance < 0 ? `Owes ${rs(-money.balance)}` : money.balance > 0 ? `Gets back ${rs(money.balance)}` : "All square"}
              sub={`${money.balance + money.share >= 0 ? `Paid ${rs(money.balance + money.share)}` : `Holds ${rs(-money.balance - money.share)}`}, share ${rs(money.share)}`}
              end={<ChevronRight size={20} aria-hidden />}
              onClick={openMoney}
            />
          </div>
        </Section>
      )}
    </>
  );
}
