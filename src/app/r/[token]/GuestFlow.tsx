"use client";

import { COUNTRIES, joinPhone } from "@/lib/phone";
import { useState, useTransition } from "react";
import { Check, ChevronDown, ChevronLeft, Lock, Phone, User } from "lucide-react";
import { formatDay, formatWhen, t, tFor } from "@/lib/i18n";
import { eventDays, splitLead } from "@/lib/text";
import { pick, type ArrivalSlot, type HouseholdView, type InviteFor, type Lang } from "@/lib/types";
import { MAX_HEADS } from "@/lib/validate";
import { displayPhone } from "@/lib/outreach";
import Stepper from "../../ui/Stepper";
import { reportNotUs, submitReply } from "./actions";
import Logo from "../../ui/Logo";
import CardButton from "./CardButton";
import FriendsCard from "./FriendsCard";
import { BigButton, card, dietSplit, ErrorLine, FoodPick, ForPill, heading, NowFamily } from "./pieces";
import TripReply from "./TripReply";
import { SECOND_LANGUAGES, type SecondCode } from "@/lib/languages";

type Step = "changed" | "confirm" | "form" | "done" | "notus";

interface Answer {
  coming: boolean | null;
  heads: number;
  veg: number;
  arrivalSlot: ArrivalSlot;
}

const SLOTS: ArrivalSlot[] = ["early", "on_time", "late"];

const infoBox = "rounded-[14px] border border-sky bg-haldi-soft px-3.5 py-3 text-base text-ink-e";
const dashedRow = "border-t border-sand";

function initialAnswers(view: HouseholdView): Record<string, Answer> {
  // A wedding's reply starts at 2; other events start at the family's guest count (stage 2).
  const start = view.party ? Math.min(view.household.softCap ?? 2, MAX_HEADS) : 2;
  const out: Record<string, Answer> = {};
  for (const f of view.functions) {
    const r = view.responses.find((x) => x.functionId === f.id);
    out[f.id] = r
      ? { coming: r.status === "yes", heads: r.heads || start, veg: r.status === "yes" ? r.veg : start, arrivalSlot: r.arrivalSlot ?? "on_time" }
      : { coming: null, heads: start, veg: start, arrivalSlot: "on_time" };
  }
  return out;
}

export default function GuestFlow({
  token,
  view,
  closed,
  coming = false,
  source,
  initialLang,
  cardFont,
}: {
  token: string;
  view: HouseholdView;
  closed: boolean;
  /** They said yes on the page before: straight to the form. */
  coming?: boolean;
  source: "qr" | "link";
  /** Language chosen last time for this household on this phone (cookie), if any. */
  initialLang?: Lang;
  /** The font the name is written in on the invitation card. */
  cardFont: { family: string; className: string };
}) {
  const hasReplied = view.responses.length > 0;
  const [lang, setLangState] = useState<Lang>(initialLang ?? (view.household.name.mr ? (view.event.secondLang ?? "mr") : "en"));
  const setLang = (next: Lang) => {
    setLangState(next);
    // Remember the choice for this household on this phone (path = this link), so its page opens in it next time
    // and other households' links keep their own language (owner, 24 Nov). The old phone-wide cookie is removed.
    document.cookie = `pangat_lang_hh=${next}; path=/r/${token}; max-age=31536000; samesite=lax`;
    document.cookie = "pangat_lang=; path=/; max-age=0; samesite=lax";
  };
  // Replied to some functions but not all (one was added later): open the form, not the thank-you page.
  const unanswered = view.functions.some((f) => !view.responses.some((r) => r.functionId === f.id));
  const party = view.party;
  const askArrival = !party || party.askArrival;
  // A party with one function: the invitation and the reply share one screen.
  const single = !!party && (view.functions.length === 1 || party.trip);
  // Only the person invited: no counts, and the words are for one.
  const one = party?.inviteFor === "person";
  // The host changed who the invitation is for since they said yes: told once, until they answer.
  const [changed, setChanged] = useState(!closed && !!view.saidBefore);
  const [step, setStep] = useState<Step>(changed ? (one ? "changed" : "form") : closed ? "done" : hasReplied ? (unanswered ? "form" : "done") : single || coming ? "form" : "confirm");
  const [answers, setAnswers] = useState(() => initialAnswers(view));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [cantNow, setCantNow] = useState(false);

  const update = (id: string, patch: Partial<Answer>) => {
    setError(null); // an earlier "answer every function" no longer applies once they answer
    setAnswers((prev) => {
      const next = { ...prev[id], ...patch };
      next.heads = Math.min(Math.max(next.heads, 1), MAX_HEADS);
      // The non-veg count is what they set (owner, 20 Nov: non-veg first); a headcount change moves the veg count.
      // It starts at 0 non-veg, i.e. everyone veg, as before (owner, 19 Nov).
      if (patch.heads !== undefined && patch.veg === undefined) next.veg = next.heads - (prev[id].heads - prev[id].veg);
      next.veg = Math.min(Math.max(next.veg, 0), next.heads);
      return { ...prev, [id]: next };
    });
  };

  const send = (list: { functionId: string; coming: boolean; heads: number; veg: number; arrivalSlot: ArrivalSlot | null }[]) => {
    setError(null);
    startTransition(async () => {
      const result = await submitReply({ token, source, answers: list });
      if (result.ok) {
        setStep("done");
        setChanged(false);
      } else setError(t(lang, result.error === "closed" ? "closed" : result.error === "incomplete" ? "answerAll" : "error"));
    });
  };

  const submit = (chosen: Record<string, Answer> = answers) => {
    const missed = view.functions.find((f) => chosen[f.id].coming === null);
    if (missed) {
      setError(party ? t(lang, "answerToo").replace("{name}", pick(missed.name, lang)) : t(lang, "answerAll"));
      return;
    }
    send(
      view.functions.map((f) => {
        const a = chosen[f.id];
        return { functionId: f.id, coming: a.coming === true, heads: a.coming ? a.heads : 0, veg: a.coming ? a.veg : 0, arrivalSlot: a.coming && askArrival ? a.arrivalSlot : null };
      }),
    );
  };

  const anyComing = view.functions.some((f) => answers[f.id].coming);
  const less = t(lang, "oneLess");
  const more = t(lang, "oneMore");
  const eventName = pick(view.event.name, lang);
  const householdName = pick(view.household.name, lang);
  const days = eventDays(
    view.functions.map((f) => f.startsAt),
    lang,
  );
  const langButton = view.event.secondLang ? <LangButton lang={lang} second={view.event.secondLang} onSwitch={setLang} /> : null;
  /** Their food on everything they said yes to: non-veg, veg, or null when it differs or isn't asked. */
  const mixed = view.functions.some((f) => f.catered && !f.vegOnly);
  const eats = new Set(view.responses.filter((r) => r.status === "yes" && view.functions.some((f) => f.id === r.functionId && f.catered && !f.vegOnly)).map((r) => r.veg < r.heads));
  const food = eats.size === 1 ? [...eats][0] : null;
  const asReplied = view.responses.map((r) => ({ functionId: r.functionId, coming: r.status === "yes", heads: r.heads, veg: r.veg, arrivalSlot: r.arrivalSlot }));
  /** Both of a one-function party's answers send at once. */
  const answerNow = (coming: boolean) => {
    const f = view.functions[0];
    update(f.id, { coming });
    submit({ ...answers, [f.id]: { ...answers[f.id], coming } });
  };

  // svh, not 100vh (owner, 20 Nov, Galaxy S25): phone browsers count 100vh as if their address bar were
  // hidden, so the page was taller than the screen and the last line scrolled.
  return (
    <main lang={lang} className="mx-auto flex min-h-svh max-w-xl flex-col">
      {step === "confirm" && (
        <>
          <TopBar
            left={
              <Logo lang={lang === "en" ? "en" : "mr"} className="h-9" />
            }
            right={langButton}
          />
          {/* One screen on a phone inside WhatsApp (owner, 20 Nov: the one link in the message lands here,
              cards included): about 575 px at 360 wide. It still scrolls for guests with large text. */}
          <div className={`${card} mx-4 mt-2.5 px-[18px] pb-[22px] pt-5 text-center`}>
            <p className="text-sm font-bold text-maroon">{t(lang, "invitedBy")}</p>
            <p className={`${heading} wrap-names mt-0.5 text-[28px] leading-[1.3] text-maroon`}>{eventName}</p>
            {party ? (
              <div className="mt-1.5 space-y-1">
                {view.functions.map((f) => (
                  <div key={f.id}>
                    <p className="font-bold">{pick(f.name, lang)}</p>
                    <FunctionWhen f={f} lang={lang} />
                  </div>
                ))}
              </div>
            ) : (
              days && <p className="text-[15px] text-ink-e-soft">{days}</p>
            )}
            <ForPill inviteFor={party?.inviteFor} lang={lang} className="mt-2.5" />
            <CardLinks token={token} cards={view.cards ?? []} lang={lang} font={cardFont} compact className="mt-3" />
          </div>
          <div className={`${card} mx-4 mt-3 rounded-2xl px-3.5 py-2.5 text-center`}>
            <p className={`${heading} wrap-names text-[22px] leading-[1.3] text-ink-e`}>{householdName}</p>
          </div>
          <h1 className="mx-4 mb-2.5 mt-4 text-center text-xl font-bold leading-[1.4]">{t(lang, "isThisYou")}</h1>
          <div className="grid gap-2.5 px-4">
            <BigButton size="md" onClick={() => setStep("form")}>
              {tFor(lang, "yesThatsUs", one)}
            </BigButton>
            <BigButton variant="outline" size="md" onClick={() => setStep("notus")}>
              {tFor(lang, "notUs", one)}
            </BigButton>
          </div>
          {/* Left out on short screens, so the two answers stay in view. */}
          <p className="mx-4 mb-3.5 mt-auto pt-3 text-center text-sm text-ink-e-soft [@media(max-height:620px)]:hidden">{t(lang, "quickNoSignup")}</p>
        </>
      )}

      {step === "changed" && (
        <>
          <TopBar right={langButton} />
          <div className="px-5 pt-5 text-center">
            <h1 className={`${heading} text-[28px] leading-[1.3] text-maroon`}>{t(lang, "nowPerson")}</h1>
            <p className="mt-2 text-lg">
              {t(lang, "nowPersonText")
                .replace("{n}", String(view.saidBefore))
                .replace("{food}", food === null ? "" : `, ${t(lang, food ? "nonVegShort" : "veg")}`)}
            </p>
          </div>
          <div className={`${card} mx-4 mt-5 px-4 py-4`}>
            <p className="text-[15px] font-bold text-ink-e-soft">{t(lang, "yourReply")}</p>
            <p className={`${heading} wrap-names text-xl text-maroon`}>{eventName}</p>
            <p className="font-bold">
              {t(lang, "coming")} · 1 {t(lang, "person")}
            </p>
          </div>
          <div className="grid gap-2.5 px-4 pb-6 pt-5">
            {error && <ErrorLine>{error}</ErrorLine>}
            <BigButton disabled={pending} onClick={() => (unanswered ? setStep("form") : send(asReplied))}>
              {pending ? t(lang, "saving") : t(lang, "fineComing")}
            </BigButton>
            {mixed && (
              <BigButton variant="outline" size="md" disabled={pending} onClick={() => setStep("form")}>
                {t(lang, "changeFood")}
              </BigButton>
            )}
            <BigButton
              variant="outline"
              size="md"
              disabled={pending}
              onClick={() => {
                setAnswers((all) => Object.fromEntries(Object.entries(all).map(([id, a]) => [id, { ...a, coming: false }])));
                setCantNow(true);
                send(view.functions.map((f) => ({ functionId: f.id, coming: false, heads: 0, veg: 0, arrivalSlot: null })));
              }}
            >
              {t(lang, "cannotNow")}
            </BigButton>
          </div>
        </>
      )}

      {changed && !one && step === "form" && !party?.trip && !single && <NowFamily lang={lang} />}

      {step === "notus" && <NotUs token={token} lang={lang} party={!!party} langButton={langButton} onBack={() => setStep(single ? "form" : "confirm")} />}

      {party?.trip && (step === "form" || step === "done") && (
        <TripReply
          key={cantNow ? "no" : "yes"}
          startNo={cantNow}
          nowFamily={changed && !one}
          view={view}
          lang={lang}
          eventName={eventName}
          householdName={householdName}
          langButton={langButton}
          closed={closed}
          done={step === "done"}
          error={error}
          pending={pending}
          onSend={send}
          onChange={() => setStep("form")}
          onNotUs={hasReplied ? null : () => setStep("notus")}
          clearError={() => setError(null)}
          friendsCard={<FriendsCard token={token} friends={view.friends} lang={lang} />}
          closedNote={<ClosedHost lang={lang} phone={view.contactPhone} />}
        />
      )}

      {step === "form" && single && !party?.trip && (
        <OneFunction
          f={view.functions[0]}
          a={answers[view.functions[0].id]}
          lang={lang}
          askArrival={askArrival}
          eventName={eventName}
          householdName={householdName}
          cutoffAt={view.event.cutoffAt}
          langButton={langButton}
          error={error}
          pending={pending}
          update={(patch) => update(view.functions[0].id, patch)}
          one={one}
          inviteFor={party?.inviteFor}
          nowFamily={changed && !one}
          onAnswer={answerNow}
          onNotUs={hasReplied ? null : () => setStep("notus")}
        />
      )}

      {step === "form" && !single && (
        <>
          <div className="flex items-center justify-between gap-2.5 border-b border-sand px-4 pb-3 pt-3.5">
            <div className="min-w-0">
              <h1 className={`${heading} wrap-names text-[22px] leading-[1.3] text-maroon`}>{eventName}</h1>
              <p className="wrap-names text-sm text-ink-e-soft">{householdName}</p>
            </div>
            {langButton}
          </div>
          <p className="mx-4 mb-4 mt-[18px] text-lg leading-[1.6]">{tFor(lang, "intro", one)}</p>
          <div className="grid gap-3.5 px-3">
            {view.functions.map((f) => {
              const a = answers[f.id];
              return (
                <fieldset key={f.id} className={`${card} min-w-0 p-4`}>
                  <legend className="sr-only">{pick(f.name, lang)}</legend>
                  <p className={`${heading} wrap-names text-2xl leading-[1.35] text-maroon`} aria-hidden="true">
                    {pick(f.name, lang)}
                  </p>
                  <FunctionWhen f={f} lang={lang} />
                  <div className={`mt-3.5 grid grid-cols-2 gap-2 ${a.coming ? "mb-1.5" : ""}`}>
                    <Choice tone="yes" selected={a.coming === true} onClick={() => update(f.id, { coming: true })}>
                      {t(lang, "coming")}
                    </Choice>
                    <Choice tone="no" selected={a.coming === false} onClick={() => update(f.id, { coming: false })}>
                      {t(lang, "notComing")}
                    </Choice>
                  </div>
                  {a.coming && (
                    <>
                      {one && f.catered && !f.vegOnly && (
                        <div className={`${dashedRow} py-3`}>
                          <FoodPick lang={lang} nonveg={a.veg === 0} onChange={(v) => update(f.id, { veg: v ? 0 : 1 })} />
                        </div>
                      )}
                      {!one && <div className={`${dashedRow} flex items-center justify-between gap-2.5 py-3`}>
                        <span className="min-w-0 font-bold">{t(lang, "howMany")}</span>
                        <div className="shrink-0">
                          <Stepper
                            variant="guest"
                            label={t(lang, "howMany")}
                            value={a.heads}
                            min={1}
                            max={MAX_HEADS}
                            onChange={(heads) => update(f.id, { heads })}
                            lessLabel={less}
                            moreLabel={more}
                          />
                        </div>
                      </div>}
                      {f.catered && f.vegOnly && <p className="text-[15px] text-ink-e-soft">{t(lang, "vegOnlyNote")}</p>}
                      {!one && f.catered && !f.vegOnly && (
                        <div className={`${dashedRow} flex items-center justify-between gap-2.5 py-3`}>
                          <span className="min-w-0">
                            <span className="block font-bold">{t(lang, "howManyNonVeg")}</span>
                            <span className="text-sm text-ink-e-soft">
                              {t(lang, "vegetarian")}: {a.veg}
                            </span>
                          </span>
                          <div className="shrink-0">
                            <Stepper
                              variant="guest"
                              label={t(lang, "howManyNonVeg")}
                              value={a.heads - a.veg}
                              min={0}
                              max={a.heads}
                              onChange={(nonVeg) => update(f.id, { veg: a.heads - nonVeg })}
                              lessLabel={less}
                              moreLabel={more}
                            />
                          </div>
                        </div>
                      )}
                      {askArrival && <Arrival lang={lang} value={a.arrivalSlot} onChange={(arrivalSlot) => update(f.id, { arrivalSlot })} />}
                    </>
                  )}
                </fieldset>
              );
            })}
          </div>
          <div className="px-4 pb-7 pt-5">
            {error && <ErrorLine className="mb-3">{error}</ErrorLine>}
            <BigButton onClick={() => submit()} disabled={pending}>
              {pending ? t(lang, "saving") : tFor(lang, "submit", one)}
            </BigButton>
            <p className="mt-2.5 text-center text-sm text-ink-e-soft">{t(lang, "changeBy").replace("{date}", formatDay(view.event.cutoffAt, lang))}</p>
          </div>
        </>
      )}

      {step === "done" && !party?.trip && (
        <>
          <TopBar right={langButton} />
          {hasReplied || !closed ? <Thanks text={t(lang, anyComing ? "thanksYes" : "thanksNo")} /> : null}
          <section aria-labelledby="your-reply" className={`${card} mx-4 mt-[22px] px-4 py-1.5`}>
            <h2 id="your-reply" className="wrap-names mb-0.5 mt-2.5 text-[15px] font-bold text-ink-e-soft">
              {t(lang, "yourReply")} · {householdName}
            </h2>
            <ul>
              {view.functions.map((f) => {
                const a = answers[f.id];
                return (
                  <li key={f.id} className="border-b border-sand py-3 last:border-b-0">
                    {/* Wraps instead of squeezing: the status drops to its own line rather than breaking the name mid-word. */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2.5">
                      <span className={`${heading} wrap-names text-xl text-maroon`}>{pick(f.name, lang)}</span>
                      <span className="ml-auto text-right font-bold">
                        {a.coming === null ? (
                          "—"
                        ) : a.coming ? (
                          <>
                            {t(lang, "coming")} · {a.heads} {t(lang, a.heads === 1 ? "person" : "people")}
                          </>
                        ) : (
                          <span className="text-ink-e-soft">{t(lang, "notComing")}</span>
                        )}
                      </span>
                    </div>
                    {/* Date and time on the left, the veg / non-veg split on the right, same line and size (owner, 12 Nov). */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2.5">
                      <FunctionWhen f={f} lang={lang} showMap small />
                      {a.coming && f.catered && (
                        <span className="mt-0.5 ml-auto text-right text-sm text-ink-e-soft">
                          {one ? t(lang, a.veg ? "veg" : "nonVegShort") : f.vegOnly ? t(lang, "allVeg") : dietSplit(a.heads, a.veg, lang)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <CardLinks token={token} cards={view.cards ?? []} lang={lang} font={cardFont} className="mx-4 mt-[18px]" />
          {closed && party ? (
            <ClosedHost lang={lang} phone={view.contactPhone} />
          ) : closed ? (
            <p className={`${infoBox} mx-4 mt-[18px] flex items-start gap-2`}>
              <Lock className="mt-1 h-4 w-4 shrink-0 text-haldi-deep" aria-hidden="true" />
              {view.contactPhone ? (
                <span>
                  {t(lang, "closedCall")}{" "}
                  <a href={`tel:${view.contactPhone}`} className="whitespace-nowrap font-bold text-maroon underline underline-offset-2">
                    {displayPhone(view.contactPhone)}
                  </a>
                  .
                </span>
              ) : (
                t(lang, "closed")
              )}
            </p>
          ) : (
            <>
              <p className={`${infoBox} mx-4 mt-[18px]`}>
                {t(lang, "changeUntil")} <strong>{formatDay(view.event.cutoffAt, lang)}</strong>
              </p>
              <div className="px-4 pt-4">
                <BigButton variant="outline" size="md" onClick={() => setStep("form")}>
                  {tFor(lang, "change", one)}
                </BigButton>
              </div>
            </>
          )}
          <FriendsCard token={token} friends={hasReplied || !closed ? view.friends : null} lang={lang} />
          <p className="wrap-names mx-4 mb-[22px] mt-auto pt-8 text-center text-sm text-ink-e-soft">
            {eventName}
            {days ? ` · ${days}` : ""}
          </p>
        </>
      )}
    </main>
  );
}

/** Replies are closed on an event that isn't a wedding: call the host. */
function ClosedHost({ lang, phone }: { lang: Lang; phone?: string | null }) {
  return (
    <div className="px-4 pt-[18px]">
      <p className={`${infoBox} flex items-start gap-2`}>
        <Lock className="mt-1 h-4 w-4 shrink-0 text-haldi-deep" aria-hidden="true" />
        <span>{t(lang, "closedHost")}</span>
      </p>
      {phone && (
        <a
          href={`tel:${phone}`}
          className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] border-2 border-maroon bg-maroon px-4 text-[19px] font-bold text-white"
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
          {t(lang, "callNumber").replace("{n}", displayPhone(phone) ?? "")}
        </a>
      )}
    </div>
  );
}

function TopBar({ left, right }: { left?: React.ReactNode; right: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-3 px-4 pt-2.5 ${left ? "justify-between" : "justify-end"}`}>
      {left}
      {right}
    </div>
  );
}

/** Shows the other language; the choice is remembered on this phone. */
function LangButton({ lang, second, onSwitch }: { lang: Lang; second: SecondCode; onSwitch: (l: Lang) => void }) {
  const other: Lang = lang === "en" ? second : "en";
  return (
    <button
      type="button"
      lang={other}
      onClick={() => onSwitch(other)}
      className="min-h-11 shrink-0 rounded-full border-2 border-sand bg-card-e px-4 text-base font-bold text-ink-e hover:border-maroon"
    >
      {other === "en" ? "English" : SECOND_LANGUAGES[second].own}
    </button>
  );
}

function Thanks({ text }: { text: string }) {
  const [lead, rest] = splitLead(text);
  return (
    <div className="px-5 pt-[18px] text-center">
      <div className="mx-auto flex h-[76px] w-[76px] items-center justify-center rounded-full bg-sand">
        <svg viewBox="0 0 24 24" className="h-10 w-10 text-maroon" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </div>
      <h1 className={`${heading} mb-1 mt-4 text-[32px] leading-[1.35] text-maroon`}>{lead}</h1>
      {rest && <p className="text-[19px]">{rest}</p>}
    </div>
  );
}

function FunctionWhen({ f, lang, showMap = true, small = false }: { f: HouseholdView["functions"][number]; lang: Lang; showMap?: boolean; small?: boolean }) {
  return (
    <p className={`wrap-names text-ink-e-soft ${small ? "mt-0.5 text-sm" : "text-[15px]"}`}>
      {formatWhen(f.startsAt, lang)}
      {f.venue && ` · ${f.venue}`}
      {showMap && f.mapUrl && (
        <>
          {" · "}
          <a className="font-bold text-maroon underline underline-offset-2 hover:text-maroon-dark" href={f.mapUrl} target="_blank" rel="noreferrer">
            {t(lang, "map")}
          </a>
        </>
      )}
    </p>
  );
}

/** "This isn't us": take their mobile so a host can send them their own link. Reveals nothing about the guest list. */
function NotUs({ token, lang, party, langButton, onBack }: { token: string; lang: Lang; party: boolean; langButton: React.ReactNode; onBack: () => void }) {
  const [country, setCountry] = useState("IN");
  const [mobile, setMobile] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [lead, rest] = splitLead(t(lang, party ? "notUsAskHost" : "notUsAsk"));

  return (
    <>
      <TopBar
        left={
          sent ? undefined : (
            <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-1 px-1 font-bold text-maroon hover:text-maroon-dark">
              <ChevronLeft className="h-[22px] w-[22px]" aria-hidden="true" />
              {t(lang, "back")}
            </button>
          )
        }
        right={langButton}
      />
      <div className="px-5 pt-6">
        <h1 className={`${heading} text-[32px] leading-[1.25] text-maroon`}>{lead}</h1>
        {rest && <p className="mt-2.5 text-lg">{rest}</p>}
      </div>
      {sent ? (
        <p role="status" className={`${infoBox} mx-4 mt-6`}>
          {t(lang, party ? "notUsThanksHost" : "notUsThanks")}
        </p>
      ) : (
        <div className={`${card} mx-4 mt-6 p-[18px]`}>
          <label htmlFor="notus-mobile" className="mb-2 block font-bold">
            {t(lang, "mobileLabel")}
          </label>
          <div className="flex items-stretch overflow-hidden rounded-[14px] border-2 border-maroon bg-white focus-within:shadow-[0_0_0_4px_rgba(247,197,138,0.7)]">
            {/* Country code (owner, 14 Nov): India first; relatives abroad pick theirs. The closed box shows just "+91"
                (the full name was cut to "+91 Indi"); the list itself, invisible on top, opens with every country named. */}
            <div className="relative flex shrink-0 items-center gap-1 border-r border-sand bg-cream px-3 font-bold text-ink-e-soft">
              <span aria-hidden="true">+{COUNTRIES.find((c) => c.iso === country)?.code ?? "91"}</span>
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                aria-label={t(lang, "countryCode")}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.iso} value={c.iso}>
                    +{c.code} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              id="notus-mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "notus-error" : undefined}
              className="min-h-14 min-w-0 flex-1 border-0 bg-white px-3.5 text-[22px] tracking-[0.04em] text-ink-e outline-none! placeholder:text-ink-e-soft/60"
              placeholder="98765 43210"
            />
          </div>
          {error && (
            <div id="notus-error">
              <ErrorLine className="mt-2">{error}</ErrorLine>
            </div>
          )}
          <BigButton
            size="md"
            className="mt-4"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const r = await reportNotUs(token, joinPhone(country, mobile));
                if (r.ok) setSent(true);
                else setError(t(lang, r.error === "bad_mobile" ? "badMobile" : party ? "notUsHelpHost" : "notUsHelp"));
              })
            }
          >
            {pending ? t(lang, "saving") : t(lang, "send")}
          </BigButton>
        </div>
      )}
    </>
  );
}

function Arrival({ lang, value, onChange }: { lang: Lang; value: ArrivalSlot; onChange: (slot: ArrivalSlot) => void }) {
  return (
    <div className={`${dashedRow} pt-3`}>
      <p className="mb-2 font-bold">{t(lang, "arrival")}</p>
      <div className="grid grid-cols-3 gap-2">
        {SLOTS.map((slot) => (
          <button
            key={slot}
            type="button"
            aria-pressed={value === slot}
            onClick={() => onChange(slot)}
            className={`min-h-12 rounded-xl border-2 px-1 text-base font-bold leading-tight ${
              value === slot ? "border-maroon bg-maroon text-white" : "border-sand bg-white text-ink-e hover:border-maroon"
            }`}
          >
            {t(lang, slot)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A party with one function: the invitation and the reply on one screen, answered by one button. */
function OneFunction({
  f,
  a,
  lang,
  askArrival,
  eventName,
  householdName,
  cutoffAt,
  langButton,
  error,
  pending,
  one,
  inviteFor,
  nowFamily,
  update,
  onAnswer,
  onNotUs,
}: {
  f: HouseholdView["functions"][number];
  a: Answer;
  lang: Lang;
  askArrival: boolean;
  eventName: string;
  householdName: string;
  cutoffAt: string;
  langButton: React.ReactNode;
  error: string | null;
  pending: boolean;
  /** The invitation is only for one person. */
  one: boolean;
  inviteFor?: InviteFor | null;
  /** They said yes for themselves, and the family has been invited since. */
  nowFamily: boolean;
  update: (patch: Partial<Answer>) => void;
  onAnswer: (coming: boolean) => void;
  /** Null once they have replied: it was for them. */
  onNotUs: (() => void) | null;
}) {
  const less = t(lang, "oneLess");
  const more = t(lang, "oneMore");
  const nonVeg = a.heads - a.veg;
  const mixed = f.catered && !f.vegOnly;
  return (
    <>
      <div className="flex items-center justify-between gap-2.5 px-4 pt-3">
        <p className="wrap-names min-w-0 font-bold text-ink-e-soft">{t(lang, "forName").replace("{name}", householdName)}</p>
        {langButton}
      </div>
      <div className={`${card} mx-4 mt-3 px-[18px] py-4 text-center`}>
        <p className="text-sm font-bold text-maroon">{t(lang, "invitedBy")}</p>
        <h1 className={`${heading} wrap-names mt-0.5 text-[28px] leading-[1.3] text-maroon`}>{eventName}</h1>
        <FunctionWhen f={f} lang={lang} />
        <ForPill inviteFor={inviteFor} lang={lang} className="mt-2.5" />
      </div>
      {nowFamily && <NowFamily lang={lang} />}
      <div className={`${card} mx-4 mt-3 px-4 py-1.5 empty:hidden`}>
        {one && mixed && (
          <div className="py-3">
            <FoodPick lang={lang} nonveg={nonVeg > 0} onChange={(v) => update({ veg: v ? 0 : 1 })} />
          </div>
        )}
        {!one && <div className="flex items-center justify-between gap-2.5 py-3">
          <span className="min-w-0 font-bold">{t(lang, "howManyYou")}</span>
          <div className="shrink-0">
            <Stepper variant="guest" label={t(lang, "howManyYou")} value={a.heads} min={1} max={MAX_HEADS} onChange={(heads) => update({ heads })} lessLabel={less} moreLabel={more} />
          </div>
        </div>}
        {f.catered && f.vegOnly && <p className={`${one ? "py-3" : "pb-3"} text-[15px] text-ink-e-soft`}>{t(lang, "vegOnlyNote")}</p>}
        {!one && mixed && (
          <div className={`${dashedRow} py-3`}>
            <div className="flex items-center justify-between gap-2.5">
              <span className="min-w-0">
                <span className="block font-bold">{t(lang, "howManyNonVeg")}</span>
                <span className="text-sm text-ink-e-soft">
                  {t(lang, "vegetarian")}: {a.veg}
                </span>
              </span>
              <div className="shrink-0">
                <Stepper variant="guest" label={t(lang, "howManyNonVeg")} value={nonVeg} min={0} max={a.heads} onChange={(n) => update({ veg: a.heads - n })} lessLabel={less} moreLabel={more} />
              </div>
            </div>
            {/* The split as small people: green vegetarian, brown non-vegetarian. */}
            <div className="mt-2 flex flex-wrap gap-0.5" aria-hidden="true">
              {Array.from({ length: a.heads }, (_, i) => (
                <User key={i} className={`h-5 w-5 ${i < a.veg ? "text-maroon" : "text-haldi-deep"}`} />
              ))}
            </div>
          </div>
        )}
        {askArrival && (
          <div className="pb-3">
            <Arrival lang={lang} value={a.arrivalSlot} onChange={(arrivalSlot) => update({ arrivalSlot })} />
          </div>
        )}
      </div>
      <div className="grid gap-2.5 px-4 pt-4">
        {error && <ErrorLine>{error}</ErrorLine>}
        <BigButton onClick={() => onAnswer(true)} disabled={pending}>
          {pending ? t(lang, "saving") : a.heads === 1 ? t(lang, nowFamily ? "stillMe" : "yesMe") : t(lang, "yesUs").replace("{n}", String(a.heads))}
        </BigButton>
        <BigButton variant="outline" size="md" onClick={() => onAnswer(false)} disabled={pending}>
          {tFor(lang, "sorryNo", one)}
        </BigButton>
        {onNotUs && (
          <button type="button" onClick={onNotUs} className="min-h-11 justify-self-center px-2 font-bold text-maroon underline underline-offset-2">
            {tFor(lang, "notForUs", one)}
          </button>
        )}
      </div>
      <p className="mt-auto px-4 pb-4 pt-3 text-center text-sm text-ink-e-soft">{t(lang, "changeBy").replace("{date}", formatDay(cutoffAt, lang))}</p>
    </>
  );
}

/** Coming / Can't come. Selected "coming" is green, selected "can't come" is dark grey; both get a tick. */
function Choice({ children, selected, onClick, tone }: { children: React.ReactNode; selected: boolean; onClick: () => void; tone: "yes" | "no" }) {
  const on = tone === "yes" ? "border-maroon bg-maroon text-white" : "border-ink-e-soft bg-ink-e-soft text-white";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-[54px] w-full items-center justify-center gap-1.5 rounded-[14px] border-2 px-2 text-center font-bold leading-tight ${
        selected ? on : "border-sand bg-white text-ink-e hover:border-maroon"
      }`}
    >
      {selected && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}

/**
 * "View the invitation card" (or one button per language when both are offered). Each makes the card with the
 * household's name on this page and opens it, then becomes a menu: Open, Save, Share (owner, 20 Nov: one page,
 * no card page in between). `compact` puts two buttons side by side with short labels.
 */
function CardLinks({
  token,
  cards,
  lang,
  font,
  compact = false,
  className = "",
}: {
  token: string;
  cards: ("en" | "mr")[];
  lang: Lang;
  font: { family: string; className: string };
  compact?: boolean;
  className?: string;
}) {
  if (cards.length === 0) return null;
  const row = compact && cards.length > 1;
  return (
    <div className={`flex gap-2 ${row ? "flex-wrap justify-center" : "flex-col"} ${className}`}>
      {cards.map((l) => (
        <CardButton
          key={l}
          token={token}
          cardLang={l}
          uiLang={lang}
          compact={compact}
          family={font.family}
          fontClass={font.className}
          label={cards.length === 1 ? t(lang, "viewCard") : row ? t(lang, l === "en" ? "cardEnShort" : "cardMrShort") : t(lang, l === "en" ? "cardEn" : "cardMr")}
        />
      ))}
    </div>
  );
}
