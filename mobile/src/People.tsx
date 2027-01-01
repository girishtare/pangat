import { MessageCircle, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AppHost } from "@lib/appApi";
import { friendLinkText } from "@lib/friends";
import { displayPhone } from "@lib/outreach";
import { chatLink } from "@lib/sharedExpenses";
import { shortStamp } from "@lib/when";
import { useSaving } from "./api";
import { phone, START } from "./EditFamily";
import type { Act, Detail } from "./EventPages";
import type { FormPage } from "./Reply";
import type { Owned } from "./Settings";
import { Avatar, Box, Clash, Head, many, Row, Section, Sure } from "./ui";

// Who runs the event, and which guests have signed in to see it. The owner only.

export const hostName = (h: AppHost) => h.name || h.email;
const signedIn = (h: AppHost) => (!h.joined ? "invited, not signed in yet" : h.lastSignIn ? `last signed in ${shortStamp(h.lastSignIn)}` : "not signed in yet");

export function CoOwners({ e, open }: { e: Owned; open: (d: Detail) => void }) {
  const { hosts, maxCoOwners } = e.settings;
  const room = maxCoOwners - hosts.filter((h) => !h.owner).length;
  return (
    <>
      <p className="soft">They see every family and can change the guest list. Event settings and costs stay with you.</p>
      <div className="card">
        {hosts.map((h) => (
          <Row
            key={h.id}
            lead={<Avatar name={hostName(h)} />}
            title={`${hostName(h)}${h.you ? " (you)" : ""}`}
            sub={h.owner ? "Owner" : `Co-owner, ${signedIn(h)}`}
            end={<span className="gets small">{h.owner ? "Edit" : "Open"}</span>}
            onClick={() => open({ is: "host", id: h.id })}
          />
        ))}
      </div>
      <p className="small soft">{room > 0 ? `You can invite ${room} more.` : `That’s all ${maxCoOwners}. Remove one to invite someone else.`}</p>
      {room > 0 && (
        <button type="button" className="fab" onClick={() => open({ is: "host-add" })}>
          <Plus size={24} aria-hidden /> Invite co-owner
        </button>
      )}
    </>
  );
}

export function InviteCoOwner({ e, back, put, done }: FormPage & { e: Owned }) {
  const [f, setForm] = useState({ name: "", email: "", mobile: START });
  const [lost, setLost] = useState(false);
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const set = (p: Partial<typeof f>) => (setError(null), setForm((x) => ({ ...x, ...p })));
  const save = async (x: FormEvent) => {
    x.preventDefault();
    const r = await send({ do: "host-add", name: f.name, email: f.email, mobile: phone(f.mobile), ...(lost && { again: true }) });
    if (r.ok) return done(r.event, r.message ?? `Invited ${f.name}.`, 1, r.link);
    setLost(!!r.lost);
  };
  return (
    <form className="page" noValidate onSubmit={save}>
      <Head title="Invite a co-owner" back={back} />
      <main>
        <Box label="Full name" hint="For example Sunita Kale">
          <input className="field" name="name" maxLength={120} autoCapitalize="words" autoComplete="off" value={f.name} onChange={(x) => set({ name: x.target.value })} />
        </Box>
        <Box label="Email" hint="The address they sign in with.">
          <input className="field" name="email" type="email" maxLength={254} autoCapitalize="none" autoComplete="off" value={f.email} onChange={(x) => set({ email: x.target.value })} />
        </Box>
        <Box label="Mobile (for WhatsApp)">
          <input className="field" name="mobile" type="tel" maxLength={24} autoComplete="off" value={f.mobile} onChange={(x) => set({ mobile: x.target.value })} />
        </Box>
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Sending" : "Send invitation"}</button>
      </div>
    </form>
  );
}

/** A host's name and mobile; a co-owner can be sent a new link or removed. */
export function EditHost({ e, h, back, put, done }: FormPage & { e: Owned; h: AppHost }) {
  const shown = (x: AppHost) => ({ name: x.name, mobile: displayPhone(x.mobile) || START });
  const [was, setWas] = useState(h);
  const [f, setForm] = useState(shown(h));
  const [theirs, setTheirs] = useState<AppHost | null>(null);
  const [sure, setSure] = useState(false);
  const { busy, error, setError, send } = useSaving(e.slug, put);
  const set = (p: Partial<typeof f>) => (setError(null), setForm((x) => ({ ...x, ...p })));
  const mobile = f.mobile === shown(was).mobile ? was.mobile : phone(f.mobile);
  const save = async (from: AppHost, now: { name: string; mobile: string }) => {
    setTheirs(null);
    const r = await send({ do: "host-edit", id: h.id, was: { name: from.name, mobile: from.mobile }, now });
    if (r.ok) return done(r.event, "Saved.");
    const event = r.changed && r.event?.as === "host" ? r.event : null;
    setTheirs(event?.settings?.hosts.find((x) => x.id === h.id) ?? null);
  };
  const go = async (what: "host-remove" | "host-resend") => {
    const r = await send({ do: what, id: h.id });
    if (r.ok) done(r.event, r.message ?? "Done.");
    else setSure(false);
  };
  return (
    <form className="page" noValidate onSubmit={(x) => (x.preventDefault(), save(was, { name: f.name, mobile }))}>
      <Head title={h.owner ? "Your details" : hostName(h)} back={back} />
      <main>
        <p className="soft">{h.owner ? h.email : `${h.email}, ${signedIn(h)}`}</p>
        <Box label="Full name">
          <input className="field" name="name" maxLength={120} autoCapitalize="words" autoComplete="off" value={f.name} onChange={(x) => set({ name: x.target.value })} />
        </Box>
        <Box label="Mobile (for WhatsApp)">
          <input className="field" name="mobile" type="tel" maxLength={24} autoComplete="off" value={f.mobile} onChange={(x) => set({ mobile: x.target.value })} />
        </Box>
        {!h.owner && !h.joined && (
          <p>
            <button type="button" className="btn line" disabled={busy} onClick={() => go("host-resend")}>
              Send the invitation again
            </button>
          </p>
        )}
        {!h.owner &&
          (sure ? (
            <Sure title={`Remove ${hostName(h)}?`} text="They can’t open this event any more, and get an email saying so. What they added stays." keep="Keep them" yes={busy ? "Removing" : "Remove"} busy={busy} onKeep={() => setSure(false)} onYes={() => go("host-remove")} />
          ) : (
            <p>
              <button type="button" className="btn text bad" onClick={() => setSure(true)}>
                <Trash2 size={20} aria-hidden /> Remove co-owner
              </button>
            </p>
          ))}
      </main>
      <div className="foot">
        {error && <p className="error" role="alert">{error}</p>}
        {theirs ? (
          <Clash
            busy={busy}
            theirs={() => (setWas(theirs), setForm(shown(theirs)), setTheirs(null), setError(null))}
            mine={() => save(theirs, { name: f.name === was.name ? theirs.name : f.name, mobile: mobile === was.mobile ? theirs.mobile : mobile })}
          />
        ) : (
          <button className="btn" disabled={busy}>{busy && !sure ? "Saving" : "Save"}</button>
        )}
      </div>
    </form>
  );
}

/* ---------- Guests who have signed in ---------- */

export function Members({ e, act }: { e: Owned; act: Act }) {
  const { access, members } = e.settings.friends!;
  const [sure, setSure] = useState<string | null>(null);
  const waits = (id: string) => members.some((m) => m.familyId === id && m.asking);
  const rows = [...e.families].sort((a, b) => Number(waits(b.id)) - Number(waits(a.id)));
  const run = (c: Parameters<Act["run"]>[0]) => act.run(c, "").then(() => setSure(null));
  return (
    <>
      <p className="soft">The first person to sign in from a family’s link joins at once. Anyone after that waits for a yes from their family or from you. Two people for each family.</p>
      {!rows.length && <p>Nobody is on the guest list yet.</p>}
      {rows.map((f) => {
        const mine = members.filter((m) => m.familyId === f.id);
        const inside = mine.filter((m) => !m.asking);
        const text = friendLinkText({ name: f.name, event: e.name, link: f.link, list: access.list, costs: access.costs });
        return (
          <Section key={f.id} title={f.name}>
            <div className="card">
              {mine.map((m) =>
                sure === m.id ? (
                  <div key={m.id} className="lined">
                    <Sure title={`Remove ${m.name}?`} text={`They can’t see this event any more, and their email is removed from ${f.name}. What ${f.name} replied, paid and owes stays as it is.`} keep="Keep them" yes={act.busy ? "Removing" : "Remove"} busy={act.busy} onKeep={() => setSure(null)} onYes={() => run({ do: "friend-remove", id: m.id })} />
                  </div>
                ) : (
                  <div key={m.id} className="row todo">
                    <span className="grow">
                      <span style={{ display: "block" }}>{m.asking ? <><b>{m.name}</b> wants to join</> : m.name}</span>
                      <span className="small soft" style={{ display: "block" }}>{m.email}</span>
                    </span>
                    <span className="minis">
                      {m.asking ? (
                        <>
                          <button type="button" className="btn line mini" aria-label={`Say no to ${m.name}`} disabled={act.busy} onClick={() => run({ do: "join", id: m.id, yes: false })}>No</button>
                          <button type="button" className="btn mini" aria-label={`Let ${m.name} in`} disabled={act.busy} onClick={() => run({ do: "join", id: m.id, yes: true })}>Let in</button>
                        </>
                      ) : (
                        <button type="button" className="btn text bad" aria-label={`Remove ${m.name}`} disabled={act.busy} onClick={() => setSure(m.id)}>Remove</button>
                      )}
                    </span>
                  </div>
                ),
              )}
              <Row low lead={<MessageCircle size={24} aria-hidden />} title={<span className="gets">{inside.length ? "Send the link again" : "Send the link on WhatsApp"}</span>} sub={mine.length ? undefined : "Nobody has signed in yet"} href={chatLink(f.mobile, text)} />
            </div>
          </Section>
        );
      })}
      {rows.length > 0 && <p className="small soft">{many(new Set(members.filter((m) => !m.asking).map((m) => m.familyId)).size, "family", "families")} of {rows.length} signed in.</p>}
    </>
  );
}
