"use client";

import { useEffect, useState } from "react";
import { formatRupees as rs } from "@/lib/expenses";
import { normaliseMobile } from "@/lib/guestlist";
import { entries } from "@/lib/inviteFor";
import { expensesWith, hasMoney, MAX_FAMILY, type Family, type Person, type SharerDraft } from "@/lib/sharedExpenses";
import Modal, { ModalBody, ModalFooter } from "../../../../../ui/Modal";
import { contactsToShare, saveSharersAction, stopSplittingAction, type SharerContact } from "../sharedActions";
import { Counter, many, Rows, tick, useRun, type Page } from "./bits";

interface Row extends SharerDraft {
  key: string;
  name: string;
  sub: string;
  person?: Person;
  /** Their non-veg count comes from their reply. */
  replied: boolean;
}

function startRows(people: Person[], families: Family[], one: boolean): Row[] {
  const byId = new Map(families.map((f) => [f.id, f]));
  const known = new Set(people.map((p) => p.householdId));
  // The first time, everyone who said yes is ticked.
  const first = people.every((p) => p.host);
  const reply = (f: Family) => (f.coming ? (one ? "Coming" : `Replied ${f.size}`) : "Can’t come");
  return [
    ...people.map((p): Row => {
      const f = p.householdId ? byId.get(p.householdId) : undefined;
      const sub = p.host ? "You" : p.out ? "Dropped out" : f ? reply(f) : p.contactId ? "From contacts" : "Added by you";
      return { key: p.id, id: p.id, person: p, name: p.name, mobile: p.mobile ?? undefined, size: p.size, nonveg: p.nonveg, sharing: p.sharing, sub, replied: !!f?.coming };
    }),
    ...families
      .filter((f) => !known.has(f.id))
      .map((f): Row => ({ key: f.id, householdId: f.id, name: f.name, mobile: f.mobile ?? undefined, size: f.size, nonveg: f.nonveg, sharing: first && f.coming, sub: reply(f), replied: f.coming })),
  ];
}

/** Split the cost: who is sharing, how many each pays for, and turning splitting on or off. */
export default function WhoDialog({
  slug,
  book,
  asksVeg,
  families,
  onClose,
  onDone,
  onOut,
}: Page & { families: Family[]; onClose: () => void; onDone: (m: string) => void; onOut: (p: Person) => void }) {
  const one = !!book.one;
  const [rows, setRows] = useState(() => startRows(book.people, families, one));
  const [changed, setChanged] = useState(false);
  const old = book.expenses.filter((e) => e.split === "none");
  const [shareOld, setShareOld] = useState(book.people.every((p) => p.host));
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState(false);
  const { error, busy, run } = useRun();

  const edit = (next: Row[]) => (setRows(next), setChanged(true));
  const set = (key: string, change: Partial<Row>) => edit(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const on = rows.filter((r) => r.sharing);
  const save = (start: boolean, then: () => void) =>
    run(
      () =>
        saveSharersAction(
          slug,
          rows.map(({ id, householdId, contactId, name, mobile, size, nonveg, sharing }) => ({ id, householdId, contactId, name, mobile, size, nonveg, sharing })),
          start,
          shareOld,
        ),
      then,
    );

  if (stopping) {
    return (
      <Modal title="Who’s sharing the cost" onClose={onClose}>
        <ModalBody>
          <p className="text-lg font-semibold">Stop splitting this event’s costs?</p>
          <p>Expenses, payments and shares are all kept. The page goes back to one total. Turn it on again and everything comes back as it was.</p>
        </ModalBody>
        <ModalFooter error={error}>
          <button type="button" onClick={() => setStopping(false)} className="btn btn-secondary sm:ml-auto">
            Keep splitting
          </button>
          <button type="button" disabled={busy} onClick={() => run(() => stopSplittingAction(slug), () => onDone("Splitting is off. Your expenses are all still here."))} className="btn btn-primary">
            Stop splitting
          </button>
        </ModalFooter>
      </Modal>
    );
  }

  return (
    <Modal title={book.splitting ? "Who’s sharing the cost" : "Split the cost"} onClose={onClose}>
      <ModalBody>
        <p className="text-ink-soft">{one ? "Guests who said yes are ticked. Each counts as one." : "Families who said yes are ticked. Family sizes come from their replies."}</p>
        <Rows label="Who’s sharing">
          {rows.map((r) => {
            const money = book.splitting && !!r.person && !r.person.out && hasMoney(book, r.person.id);
            const inExpenses = r.person && !r.person.host && book.splitting ? expensesWith(book, r.person.id) : 0;
            return (
              <div key={r.key} className="flex min-h-14 flex-wrap items-center gap-x-3 px-3 py-1.5">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" className={tick} checked={r.sharing} disabled={r.person?.host || money} onChange={() => set(r.key, { sharing: !r.sharing })} />
                  <span className="min-w-0">
                    <span className="wrap-names block font-semibold">{r.name}</span>
                    <span className="hint block">
                      {r.sub}
                      {inExpenses > 0 && ` · in ${many(inExpenses, "expense", "expenses")}`}
                    </span>
                  </span>
                </label>
                {money && !r.person!.host && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${r.name} can’t come any more`}
                    className="min-h-11 px-1 text-left text-[0.8125rem] font-semibold text-kumkum underline underline-offset-[3px] max-sm:order-last max-sm:-mt-2 max-sm:w-full max-sm:pl-[34px]"
                    onClick={() => (changed ? save(false, () => onOut(r.person!)) : onOut(r.person!))}
                  >
                    Can’t come
                  </button>
                )}
                {r.sharing && !one && (
                  <Counter
                    value={r.size}
                    least={1}
                    most={MAX_FAMILY}
                    onChange={(size) => set(r.key, { size, nonveg: r.replied ? r.nonveg : Math.min(size, r.nonveg) })}
                    less={`One fewer in ${r.name}’s family`}
                    more={`One more in ${r.name}’s family`}
                  />
                )}
                {/* A reply says how many eat non-veg; for anyone without one, the host does. */}
                {r.sharing && asksVeg && !r.replied && (
                  <div className="flex w-full items-center justify-between gap-3 pl-[34px]">
                    <span className="text-sm text-ink-soft">{one ? "Eats non-veg" : "of them eat non-veg"}</span>
                    {one ? (
                      <input type="checkbox" className={tick} aria-label={`${r.name} eats non-veg`} checked={r.nonveg > 0} onChange={(e) => set(r.key, { nonveg: e.target.checked ? 1 : 0 })} />
                    ) : <Counter value={r.nonveg} least={0} most={r.size} onChange={(nonveg) => set(r.key, { nonveg })} less={`One fewer eats non-veg in ${r.name}’s family`} more={`One more eats non-veg in ${r.name}’s family`} />}
                  </div>
                )}
              </div>
            );
          })}
        </Rows>
        {adding ? (
          <AddSomeone one={one} slug={slug} rows={rows} onRows={edit} onClose={() => setAdding(false)} />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="btn btn-secondary self-start">
            Add someone else
          </button>
        )}
        {!book.splitting && old.length > 0 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] bg-kumkum-soft px-3.5 py-2 font-semibold">
            <input type="checkbox" className={tick} checked={shareOld} onChange={() => setShareOld(!shareOld)} />
            Share the {many(old.length, "expense", "expenses")} already here ({rs(old.reduce((n, e) => n + e.amount, 0))})
          </label>
        )}
      </ModalBody>
      <ModalFooter error={error}>
        <p role="status" className="font-semibold max-sm:basis-full sm:flex-1">
          {entries(on.length, one)}{!one && `, ${many(on.reduce((n, r) => n + r.size, 0), "person", "people")}`}
        </p>
        {book.splitting ? (
          <>
            <button type="button" onClick={() => setStopping(true)} className="btn btn-quiet">
              Stop splitting
            </button>
            <button type="button" disabled={busy} onClick={() => (changed ? save(false, () => onDone("Who’s sharing is saved.")) : onClose())} className="btn btn-primary">
              {busy ? "Saving…" : "Done"}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Not now
            </button>
            <button type="button" disabled={busy || on.length < 2} onClick={() => save(true, () => onDone(`The cost is now split between ${entries(on.length, one)}.`))} className="btn btn-primary">
              {busy ? "Saving…" : "Start splitting"}
            </button>
          </>
        )}
      </ModalFooter>
    </Modal>
  );
}

function AddSomeone({ one, slug, rows, onRows, onClose }: { one: boolean; slug: string; rows: Row[]; onRows: (r: Row[]) => void; onClose: () => void }) {
  const [from, setFrom] = useState<"contacts" | "name">("contacts");
  const [list, setList] = useState<{ contacts: SharerContact[]; groups: { id: string; name: string }[] } | null>(null);
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [size, setSize] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);

  // Fetched when this opens, so the page doesn't carry every contact.
  useEffect(() => {
    let here = true;
    const failed = () => here && setProblem("Couldn’t load your contacts. Try again.");
    contactsToShare(slug).then((r) => (r.ok ? here && setList(r) : failed()), failed);
    return () => {
      here = false;
    };
  }, [slug]);

  const q = query.trim().toLowerCase();
  const shown = (list?.contacts ?? []).filter((c) => (!group || c.groupIds.includes(group)) && (!q || `${c.name} ${c.location ?? ""}`.toLowerCase().includes(q)));
  const add = () => {
    const clean = name.replace(/\s+/g, " ").trim();
    if (!clean) return setProblem("Type a name.");
    if (!normaliseMobile(mobile).ok) return setProblem("That mobile doesn’t look right. Check the number of digits.");
    onRows([...rows, { key: crypto.randomUUID(), name: clean, mobile, size, nonveg: 0, sharing: true, sub: "Added by you", replied: false }]);
    onClose();
  };
  const seg = (on: boolean) => `min-h-11 flex-1 rounded-[9px] text-sm font-semibold ${on ? "bg-card text-ink shadow-[0_1px_3px_rgb(25_28_27/0.18)]" : "text-ink-soft"}`;

  return (
    <div className="flex shrink-0 flex-col gap-3 rounded-[14px] border border-line bg-sand-soft p-3">
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Add someone else" className="flex flex-1 rounded-xl bg-paper-deep p-1">
          <button type="button" aria-pressed={from === "contacts"} onClick={() => (setFrom("contacts"), setProblem(null))} className={seg(from === "contacts")}>
            From contacts
          </button>
          <button type="button" aria-pressed={from === "name"} onClick={() => (setFrom("name"), setProblem(null))} className={seg(from === "name")}>
            Type a name
          </button>
        </div>
        <button type="button" onClick={onClose} className="btn btn-quiet min-h-11">
          Close
        </button>
      </div>
      {from === "contacts" ? (
        !list ? (
          !problem && <p role="status">Loading your contacts…</p>
        ) : !list.contacts.length ? (
          <p>You have no contacts yet. Type a name instead.</p>
        ) : (
          <>
            {list.groups.length > 0 && (
              <div role="group" aria-label="Your groups" className="flex flex-wrap gap-2">
                {list.groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={group === g.id}
                    onClick={() => setGroup(group === g.id ? "" : g.id)}
                    className={`min-h-11 rounded-[14px] border-2 px-3.5 text-sm font-semibold ${group === g.id ? "border-kumkum bg-kumkum-soft text-kumkum" : "border-line bg-card"}`}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            )}
            <input type="search" className="input" aria-label="Search your contacts" placeholder="Search your contacts" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="max-h-56 divide-y divide-line overflow-y-auto rounded-[14px] border border-line bg-card">
              {shown.map((c) => {
                const mine = rows.find((r) => r.contactId === c.id || r.person?.contactId === c.id);
                // Already sharing, or on the list as a family.
                const there = !mine?.person && mine ? false : rows.some((r) => r === mine || (c.mobile ? r.mobile === c.mobile : r.name.toLowerCase() === c.name.toLowerCase()));
                return (
                  <label key={c.id} className={`flex min-h-13 items-center gap-3 px-3 py-1.5 ${there ? "text-ink-soft" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      className={tick}
                      checked={!!mine || there}
                      disabled={there}
                      onChange={() =>
                        onRows(mine ? rows.filter((r) => r !== mine) : [...rows, { key: c.id, contactId: c.id, name: c.name, mobile: c.mobile ?? undefined, size: one ? 1 : (c.count ?? 1), nonveg: 0, sharing: true, sub: "From contacts", replied: false }])
                      }
                    />
                    <span className="min-w-0">
                      <span className="wrap-names block font-semibold">{c.name}</span>
                      <span className="hint block">{there ? "Already on this list" : [c.location, !one && c.count && `usually ${c.count}`].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                );
              })}
              {shown.length === 0 && <p className="p-5 text-center text-ink-soft">Nobody here matches.</p>}
            </div>
          </>
        )
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">Name</span>
              <input className="input" value={name} maxLength={120} onChange={(e) => (setName(e.target.value), setProblem(null))} onKeyDown={(e) => e.key === "Enter" && add()} />
            </label>
            <label>
              <span className="label">
                Mobile <span className="font-normal text-ink-soft">(optional)</span>
              </span>
              <input className="input" type="tel" value={mobile} placeholder="98765 43210" onChange={(e) => (setMobile(e.target.value), setProblem(null))} onKeyDown={(e) => e.key === "Enter" && add()} />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!one && <span className="flex items-center gap-3">
              <span className="text-sm font-semibold">Family size</span>
              <Counter value={size} least={1} most={MAX_FAMILY} onChange={setSize} less="One fewer in this family" more="One more in this family" />
            </span>}
            <button type="button" onClick={add} className="btn btn-secondary">
              Add them
            </button>
          </div>
        </>
      )}
      {problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
      <p className="text-sm text-ink-soft">They share the cost only. This doesn’t invite them to the event.</p>
    </div>
  );
}
