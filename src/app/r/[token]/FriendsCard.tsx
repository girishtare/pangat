import { t } from "@/lib/i18n";
import type { HouseholdView, Lang } from "@/lib/types";
import { heading } from "./pieces";

/** After replying, on get-togethers and trips: signing in shows who else is in and the costs. Never needed to reply. */
export default function FriendsCard({ token, friends, lang }: { token: string; friends: HouseholdView["friends"]; lang: Lang }) {
  if (!friends) return null;
  const which = friends.list && friends.costs ? "Both" : friends.list ? "List" : "Costs";
  return (
    <section className="mx-4 mt-[18px] flex flex-col gap-3 rounded-[18px] bg-kumkum-soft px-4 py-5">
      <h2 className={`${heading} text-xl leading-[1.3]`}>{t(lang, `seeTitle${which}`)}</h2>
      <p>{t(lang, `seeText${which}`)}</p>
      <a href={`/join/${token}`} className="flex min-h-14 items-center justify-center rounded-[14px] bg-maroon px-4 text-center text-lg font-bold text-white">
        {t(lang, "seeSignIn")}
      </a>
      <p className="text-[15px] text-ink-e-soft">{t(lang, "seeNever")}</p>
    </section>
  );
}
