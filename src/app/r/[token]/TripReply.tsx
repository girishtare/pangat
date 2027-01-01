"use client";

import { useState } from "react";
import { formatDay, t, tFor } from "@/lib/i18n";
import { startTripAnswer, tripAnswers, tripHeads, tripRange } from "@/lib/trip";
import { pick, type HouseholdView, type Lang } from "@/lib/types";
import { MAX_HEADS } from "@/lib/validate";
import Stepper from "../../ui/Stepper";
import { BigButton, card, dietSplit, ErrorLine, FoodPick, ForPill, heading, NowFamily } from "./pieces";

const question = `${heading} text-xl leading-[1.3]`;
const link = "min-h-11 self-start text-left font-bold text-maroon underline underline-offset-2";

/** A trip on one screen: how many, which days, and the reply once it's sent. Design: 31 Dec. */
export default function TripReply({
  view,
  lang,
  eventName,
  householdName,
  langButton,
  closed,
  done,
  error,
  pending,
  onSend,
  onChange,
  onNotUs,
  clearError,
  closedNote,
  friendsCard,
  startNo = false,
  nowFamily = false,
}: {
  view: HouseholdView;
  lang: Lang;
  eventName: string;
  householdName: string;
  langButton: React.ReactNode;
  closed: boolean;
  done: boolean;
  error: string | null;
  pending: boolean;
  onSend: (answers: ReturnType<typeof tripAnswers>) => void;
  onChange: () => void;
  onNotUs: (() => void) | null;
  clearError: () => void;
  closedNote: React.ReactNode;
  friendsCard: React.ReactNode;
  /** They said no on the notice before this. */
  startNo?: boolean;
  /** They said yes for themselves, and the family has been invited since. */
  nowFamily?: boolean;
}) {
  const days = view.functions;
  const ids = days.map((d) => d.id);
  const [a, setAnswer] = useState(() => startTripAnswer(ids, view.responses, Math.min(view.household.softCap ?? 2, MAX_HEADS)));
  const one = view.party?.inviteFor === "person";
  const [noDay, setNoDay] = useState(false);
  // "We can't come" is sent without touching what they chose, so changing their mind starts from it.
  const [no, setNo] = useState(startNo || view.responses.length > 0 && view.responses.every((r) => r.status === "no"));
  const change = (patch: Partial<typeof a>) => {
    setNoDay(false);
    clearError();
    setAnswer({ ...a, ...patch });
  };

  const heads = tripHeads(a, ids);
  const most = Math.max(...heads);
  const nonveg = Math.min(a.nonveg, most);
  const { catered, vegOnly, venue, mapUrl } = days[0];
  const mixed = catered && !vegOnly;
  const less = t(lang, "oneLess");
  const more = t(lang, "oneMore");
  const replied = new Set(view.responses.map((r) => r.functionId));
  const isNew = (id: string) => replied.size > 0 && !replied.has(id);
  const until = formatDay(view.event.cutoffAt, lang);

  const yes = () => {
    if (most === 0) return setNoDay(true);
    setNo(false);
    onSend(tripAnswers({ ...a, nonveg }, ids));
  };
  const cannot = () => {
    setNoDay(false);
    setNo(true);
    onSend(ids.map((functionId) => ({ functionId, coming: false, heads: 0, veg: 0, arrivalSlot: null })));
  };

  const dayText = (d: (typeof days)[number]) => (
    <span className="min-w-0">
      <span className="block font-bold">{pick(d.name, lang)}</span>
      {d.plan && <span className="wrap-names block text-[15px] text-ink-e-soft">{d.plan}</span>}
      {!done && isNew(d.id) && <span className="block text-[15px] font-semibold text-haldi-deep">{t(lang, "newDay")}</span>}
    </span>
  );
  const row = (on: boolean) => `flex min-h-16 items-center gap-3.5 rounded-[14px] border-2 px-3.5 py-2 ${on ? "border-maroon bg-kumkum-soft" : "border-sand bg-white"}`;

  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-4 pt-3">
        <p className="wrap-names min-w-0 font-bold text-ink-e-soft">{t(lang, "forName").replace("{name}", householdName)}</p>
        {langButton}
      </div>
      <div className="px-4 pt-3 text-center">
        <h1 className={`${heading} wrap-names text-[28px] leading-[1.3] text-maroon`}>{eventName}</h1>
        <p className="font-bold">
          {tripRange(
            days.map((d) => d.startsAt),
            lang,
            "long",
          )}
        </p>
        {(venue || mapUrl) && (
          <p className="wrap-names text-ink-e-soft">
            {venue}
            {venue && mapUrl && " · "}
            {mapUrl && (
              <a className="font-bold text-maroon underline underline-offset-2" href={mapUrl} target="_blank" rel="noreferrer">
                {t(lang, "map")}
              </a>
            )}
          </p>
        )}
        <ForPill inviteFor={view.party?.inviteFor} lang={lang} className="mt-2.5" />
      </div>

      {!done ? (
        <>
          {nowFamily && <NowFamily lang={lang} />}
          <div className={`${card} mx-4 mt-3.5 flex flex-col gap-[18px] px-4 py-[18px]`}>
            {!one && !a.each && (
              <div className="flex items-center justify-between gap-2.5">
                <h2 className={question}>{t(lang, "howManyYou")}</h2>
                <Stepper variant="guest" label={t(lang, "howManyYou")} value={a.count} min={1} max={MAX_HEADS} onChange={(count) => change({ count })} lessLabel={less} moreLabel={more} />
              </div>
            )}
            <div className="flex flex-col gap-2">
              <h2 className={question}>{t(lang, a.each ? "perDay" : "whichDays")}</h2>
              {days.map((d, i) =>
                a.each ? (
                  <div key={d.id} className={`${row(heads[i] > 0)} justify-between`}>
                    {dayText(d)}
                    <Stepper
                      variant="guest"
                      label={pick(d.name, lang)}
                      value={heads[i]}
                      min={0}
                      max={MAX_HEADS}
                      onChange={(n) => change({ each: { ...a.each, [d.id]: n } })}
                      lessLabel={less}
                      moreLabel={more}
                    />
                  </div>
                ) : (
                  <label key={d.id} className={`${row(a.on[d.id])} cursor-pointer`}>
                    <input
                      type="checkbox"
                      checked={a.on[d.id]}
                      onChange={(e) => change({ on: { ...a.on, [d.id]: e.target.checked } })}
                      className="h-[26px] w-[26px] shrink-0 accent-maroon"
                    />
                    {dayText(d)}
                  </label>
                ),
              )}
              {one ? null : a.each ? (
                <button type="button" className={link} onClick={() => change({ each: null, count: Math.max(1, most), on: Object.fromEntries(ids.map((id, i) => [id, heads[i] > 0])) })}>
                  {t(lang, "sameNumber")}
                </button>
              ) : (
                <button type="button" className={link} onClick={() => change({ each: Object.fromEntries(ids.map((id, i) => [id, heads[i]])) })}>
                  {t(lang, "notSame")}
                </button>
              )}
            </div>
            {catered && vegOnly && <p className="text-[15px] text-ink-e-soft">{t(lang, "vegOnlyNote")}</p>}
            {one && mixed && <FoodPick lang={lang} nonveg={a.nonveg > 0} onChange={(v) => change({ nonveg: v ? 1 : 0 })} />}
            {!one && mixed && (
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h2 className={question}>{t(lang, "howManyNonVeg")}</h2>
                  <p className="text-[15px] text-ink-e-soft">
                    {t(lang, "vegetarian")}: {most - nonveg}
                  </p>
                </div>
                <Stepper variant="guest" label={t(lang, "howManyNonVeg")} value={nonveg} min={0} max={most} onChange={(n) => change({ nonveg: n })} lessLabel={less} moreLabel={more} />
              </div>
            )}
            {(noDay || error) && <ErrorLine>{noDay ? tFor(lang, "oneDay", one) : error}</ErrorLine>}
            <div className="grid gap-2.5">
              <BigButton onClick={yes} disabled={pending}>
                {pending
                  ? t(lang, "saving")
                  : one || most === 1
                    ? t(lang, nowFamily ? "stillMe" : "yesMe")
                    : most > 1 && (!a.each || heads.every((h) => h === most))
                      ? t(lang, "yesUs").replace("{n}", String(most))
                      : t(lang, "yesWe")}
              </BigButton>
              <BigButton variant="outline" size="md" onClick={cannot} disabled={pending}>
                {tFor(lang, "sorryNo", one)}
              </BigButton>
              {onNotUs && (
                <button type="button" onClick={onNotUs} className="min-h-11 justify-self-center px-2 font-bold text-maroon underline underline-offset-2">
                  {tFor(lang, "notForUs", one)}
                </button>
              )}
            </div>
          </div>
          <p className="mb-6 mt-3.5 px-4 text-center text-sm text-ink-e-soft">{t(lang, "changeBy").replace("{date}", until)}</p>
        </>
      ) : (
        <>
          {/* Closed before they replied: nothing to thank them for. */}
          {(!closed || replied.size > 0) && (
            <div className={`${card} mx-4 mt-3.5 flex flex-col gap-3.5 px-4 py-5`}>
              <h2 className={question}>{t(lang, no ? "sorryYou" : "seeYou")}</h2>
              {no ? (
                <p>{t(lang, "hostSees")}</p>
              ) : (
                <>
                  <dl>
                    {days.map((d, i) => (
                      <div key={d.id} className="flex justify-between gap-3 border-b border-sand py-3">
                        <dt>{dayText(d)}</dt>
                        <dd className={`whitespace-nowrap ${heads[i] ? "font-bold text-leaf" : "text-ink-e-soft"}`}>
                          {heads[i] && one ? t(lang, "coming") : heads[i] ? `${heads[i]} ${t(lang, heads[i] === 1 ? "person" : "people")}` : t(lang, "notThere")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {catered && <p>{one ? t(lang, vegOnly || !a.nonveg ? "eatVeg" : "eatNonVeg") : vegOnly ? t(lang, "allVeg") : dietSplit(most, most - nonveg, lang)}</p>}
                </>
              )}
              {!closed && (
                <>
                  <BigButton variant="outline" size="md" onClick={onChange}>
                    {tFor(lang, "change", one)}
                  </BigButton>
                  <p className="text-[15px] text-ink-e-soft">{t(lang, "changeBy").replace("{date}", until)}</p>
                </>
              )}
            </div>
          )}
          {closed && closedNote}
          {(!closed || replied.size > 0) && friendsCard}
          <div className="pb-6" />
        </>
      )}
    </>
  );
}
