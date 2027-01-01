"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { entries, type ForChange } from "@/lib/inviteFor";
import type { InviteFor } from "@/lib/types";
import ForChoice from "../../../../ui/ForChoice";
import { Alert, Section, WhatsAppIcon } from "../../../../ui/kit";
import Modal, { ModalBody, ModalFooter } from "../../../../ui/Modal";
import { previewInviteFor, saveInviteFor } from "./inviteForActions";

export interface ToTell {
  id: string;
  name: string;
  said: number;
  /** wa.me with the message written; null without a mobile. */
  href: string | null;
}

/** Event settings: the whole family, or only the person invited, and who still has to hear of a change. */
export default function InviteForSection({ slug, saved, tell, ownText }: { slug: string; saved: InviteFor | null; tell: ToTell[]; ownText: boolean }) {
  const router = useRouter();
  // Made before the question: it has always been the whole family.
  const [value, setValue] = useState<InviteFor>(saved ?? "family");
  const [asking, setAsking] = useState<{ to: InviteFor; change: ForChange } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [told, setTold] = useState<Set<string>>(new Set());
  const [busy, start] = useTransition();

  const save = (to: InviteFor) =>
    start(async () => {
      const r = await saveInviteFor(slug, to).catch(() => ({ ok: false, message: "Saving failed. Please try again." }));
      setResult(r);
      setAsking(null);
      setTold(new Set());
      if (r.ok) router.refresh();
    });
  const ask = () =>
    start(async () => {
      setResult(null);
      const r = await previewInviteFor(slug, value).catch(() => ({ ok: false as const, message: "That didn't work. Please try again." }));
      if (!r.ok) setResult(r);
      else if (r.change) setAsking({ to: value, change: r.change });
      else save(value);
    });
  const one = saved === "person";

  return (
    <Section id="invite-for" className="mt-5" title="Each invitation is for">
      <ForChoice value={value} onChange={(v) => (setValue(v), setResult(null))} />
      {saved === null && <p className="hint mt-2">Guests aren&apos;t told this yet. Save it, and their reply page says who the invitation is for.</p>}
      {result && (
        <div className="mt-3">
          <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>
        </div>
      )}
      <button type="button" onClick={ask} disabled={busy || value === saved} className="btn btn-primary mt-4 w-full sm:w-auto">
        {busy && !asking ? "Saving…" : "Save"}
      </button>
      {ownText && saved && <p className="mt-3 text-sm text-ink-soft">You wrote your own WhatsApp message. Read it again on Guests → Invitations: it isn&apos;t changed by this.</p>}

      {tell.length > 0 && (
        <div className="mt-5 rounded-[14px] border border-haldi bg-haldi-soft p-4">
          <h3 className="text-base font-bold">
            Tell {entries(tell.length, !one)}
          </h3>
          <p className="text-[0.9375rem]">
            {one
              ? "The invitation is now only for the person. They said yes for more, so tell them before they plan for it."
              : "Their family is welcome now. They said yes for themselves, so ask how many are coming."}{" "}
            A name goes once they answer.
          </p>
          <ul className="mt-3 divide-y divide-line rounded-xl bg-card px-3.5">
            {tell.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="wrap-names font-semibold">{h.name}</p>
                  <p className="text-sm text-ink-soft">{told.has(h.id) ? "Opened in WhatsApp just now" : one ? `Said ${h.said}, now counts as 1` : "Said yes, counts as 1"}</p>
                </div>
                {h.href ? (
                  <a
                    href={h.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setTold(new Set(told).add(h.id))}
                    className={`btn btn-sm shrink-0 whitespace-nowrap ${told.has(h.id) ? "btn-secondary" : "btn-whatsapp"}`}
                  >
                    <WhatsAppIcon className="h-5 w-5" />
                    {told.has(h.id) ? "Again" : "WhatsApp"}
                  </a>
                ) : (
                  <span className="text-sm font-semibold text-haldi-deep">No mobile</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {asking && (
        <Modal title={asking.to === "person" ? "Only the person invited?" : "The whole family?"} onClose={() => (setAsking(null), setValue(saved ?? "family"))}>
          <ModalBody>{asking.to === "person" ? <ToPerson change={asking.change} /> : <ToFamily change={asking.change} />}</ModalBody>
          <ModalFooter error={null}>
            <button type="button" onClick={() => (setAsking(null), setValue(saved ?? "family"))} className="btn btn-secondary sm:ml-auto">
              {asking.to === "person" ? "Keep the whole family" : "Keep one person"}
            </button>
            <button type="button" onClick={() => save(asking.to)} disabled={busy} className="btn btn-primary">
              {busy ? "Saving…" : "Change it"}
            </button>
          </ModalFooter>
        </Modal>
      )}
    </Section>
  );
}

function ToPerson({ change }: { change: ForChange }) {
  return (
    <>
      <p className="text-[1.0625rem]">
        <span className="text-ink-soft">Expect {change.from}</span> becomes <strong className="text-kumkum">Expect {change.to}</strong>
        {change.when && ` ${change.when}`}.
      </p>
      {change.fewer.length > 0 ? (
        <div>
          <p className="font-bold">{entries(change.fewer.length, false)} said yes for more than one</p>
          <ul className="mt-1.5 max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line px-3.5">
            {change.fewer.map((f) => (
              <li key={f.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="wrap-names block font-semibold">{f.name}</span>
                  {f.mixed && <span className="block text-sm text-ink-soft">Food: counted as non-veg until they say</span>}
                </span>
                <span className="whitespace-nowrap font-semibold tabular-nums">{f.said} → 1</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>Everyone who said yes said it for one person, so their replies stay as they are.</p>
      )}
      <div>
        <p className="font-bold">What stays</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Costs already saved keep their shares. New ones count each guest as one.</li>
          <li>The guest counts you typed are kept, in case you change back.</li>
          <li>Nobody is told until you send it.</li>
        </ul>
      </div>
    </>
  );
}

function ToFamily({ change }: { change: ForChange }) {
  return (
    <p>
      Nobody&apos;s reply changes now. {change.yes === 0 ? "" : change.yes === 1 ? "The 1 guest who said yes counts" : `The ${change.yes} guests who said yes count`}
      {change.yes === 0 ? "New replies say how many are coming." : " as 1 until they answer again and say how many are coming. You can send them a message next."}
    </p>
  );
}
