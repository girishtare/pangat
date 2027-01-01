"use client";

import { useState } from "react";
import { startTripAnswer, tripAnswers, tripHeads } from "@/lib/trip";
import type { ResponseRecord } from "@/lib/types";
import { Alert } from "../../../../../ui/kit";
import Stepper from "../../../../../ui/Stepper";
import { useFormAction } from "../../../../../ui/useFormAction";
import { recordReply } from "./actions";
import FoodChoice from "./FoodChoice";
import { useAfterSave } from "./HouseholdForms";

const MAX = 30;

/** A trip reply taken by phone or in person: how many, which days. The same questions as the family's own page. */
export default function TripReplyForm({
  slug,
  id,
  days,
  usual,
  asksVeg,
  replies,
  one = false,
}: {
  slug: string;
  id: string;
  days: { id: string; name: string; plan: string | null }[];
  usual: number;
  asksVeg: boolean;
  replies: Pick<ResponseRecord, "functionId" | "status" | "heads" | "nonveg">[];
  /** The invitation is only for one person. */
  one?: boolean;
}) {
  const [state, action, pending] = useFormAction(recordReply.bind(null, slug, id), { keep: true });
  useAfterSave(slug, state);
  const ids = days.map((d) => d.id);
  const [a, setAnswer] = useState(() => startTripAnswer(ids, replies, Math.min(MAX, usual)));
  const [coming, setComing] = useState<"yes" | "no" | "">(replies.length === 0 ? "" : replies.some((r) => r.status === "yes") ? "yes" : "no");
  const change = (patch: Partial<typeof a>) => setAnswer({ ...a, ...patch });
  const heads = tripHeads(a, ids);
  const most = Math.max(...heads);
  const nonveg = Math.min(a.nonveg, most);
  const row = "flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2";

  return (
    <form onSubmit={action} className="space-y-4">
      {/* The answers go to the same action as any other reply: one set of fields per day. */}
      {coming !== "" &&
        tripAnswers({ ...a, nonveg }, ids).map((x) => {
          const there = coming === "yes" && x.coming;
          return (
            <span key={x.functionId} hidden>
              <input type="hidden" name={`coming_${x.functionId}`} value={there ? "yes" : "no"} />
              <input type="hidden" name={`heads_${x.functionId}`} value={there ? x.heads : 0} />
              <input type="hidden" name={`veg_${x.functionId}`} value={there ? x.veg : 0} />
            </span>
          );
        })}
      <div className="grid grid-cols-2 gap-2">
        <label className="choice relative min-h-11">
          <input type="radio" checked={coming === "yes"} onChange={() => setComing("yes")} />
          Coming
        </label>
        <label className="choice choice-no relative min-h-11">
          <input type="radio" checked={coming === "no"} onChange={() => setComing("no")} />
          Can&apos;t come
        </label>
      </div>
      {coming === "yes" && (
        <div className="space-y-3 rounded-xl bg-sand-soft p-3.5 sm:p-4">
          {!one && !a.each && (
            <div className={row}>
              <span className="font-semibold">People</span>
              <Stepper label="People" value={a.count} min={1} max={MAX} onChange={(count) => change({ count })} />
            </div>
          )}
          <fieldset className="min-w-0">
            <legend className="mb-1 font-semibold">{a.each ? "People each day" : "Days"}</legend>
            <div className={a.each ? "space-y-2" : "flex flex-wrap gap-2"}>
              {days.map((d, i) =>
                a.each ? (
                  <div key={d.id} className={row}>
                    <span>{d.name}</span>
                    <Stepper label={d.name} value={heads[i]} min={0} max={MAX} onChange={(n) => change({ each: { ...a.each, [d.id]: n } })} />
                  </div>
                ) : (
                  <label key={d.id} className="choice choice-check min-h-11">
                    <input type="checkbox" checked={a.on[d.id]} onChange={(e) => change({ on: { ...a.on, [d.id]: e.target.checked } })} />
                    {d.name}
                  </label>
                ),
              )}
            </div>
            {!one && <button
              type="button"
              className="mt-1 min-h-11 font-bold text-kumkum underline underline-offset-2"
              onClick={() =>
                change(
                  a.each
                    ? { each: null, count: Math.max(1, most), on: Object.fromEntries(ids.map((x, i) => [x, heads[i] > 0])) }
                    : { each: Object.fromEntries(ids.map((x, i) => [x, heads[i]])) },
                )
              }
            >
              {a.each ? "Same number every day" : "Not the same number every day?"}
            </button>}
          </fieldset>
          {one && asksVeg && <FoodChoice name="food" nonveg={a.nonveg > 0} onChange={(v) => change({ nonveg: v ? 1 : 0 })} />}
          {!one && asksVeg && (
            <div className={row}>
              <span>
                <span className="font-semibold">Non-veg</span>
                <span className="block text-sm text-ink-soft">Veg: {most - nonveg}</span>
              </span>
              <Stepper label="Non-veg" value={nonveg} min={0} max={most} onChange={(n) => change({ nonveg: n })} />
            </div>
          )}
          {most === 0 && <p className="font-semibold text-haldi-deep">Choose at least one day, or pick Can&apos;t come.</p>}
        </div>
      )}
      {state && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      <button type="submit" disabled={pending || coming === "" || (coming === "yes" && most === 0)} className="btn btn-primary min-h-[52px] w-full text-base">
        {pending ? "Saving…" : "Save reply on their behalf"}
      </button>
    </form>
  );
}
