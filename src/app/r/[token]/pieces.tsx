import { CircleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import type { InviteFor, Lang } from "@/lib/types";

/* Pieces shared by the screens. Headings: Fraunces; Marathi falls through to Noto Sans Devanagari bold. */
export const heading = "font-heading-e font-semibold [font-synthesis-weight:none]";
export const card = "rounded-[18px] border border-sand bg-card-e";

export function ErrorLine({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="alert" className={`flex items-start gap-1.5 text-[15px] font-semibold text-danger ${className}`}>
      <CircleAlert className="mt-[3px] h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

export function BigButton({
  children,
  onClick,
  disabled,
  variant = "primary",
  size = "lg",
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "outline";
  size?: "lg" | "md";
  className?: string;
}) {
  const look =
    variant === "primary"
      ? "border-maroon bg-maroon text-white hover:border-maroon-dark hover:bg-maroon-dark"
      : "border-maroon bg-card-e text-maroon hover:bg-sand/40";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center justify-center rounded-[14px] border-2 px-4 text-center font-bold leading-tight disabled:cursor-not-allowed disabled:opacity-60 ${
        size === "lg" ? "min-h-[60px] text-xl" : "min-h-14 text-[19px]"
      } ${look} ${className}`}
    >
      {children}
    </button>
  );
}

/** "all veg", "all non-veg", or "1 non-veg, 2 veg" (non-veg first), in the guest's language. */
export function dietSplit(heads: number, veg: number, lang: Lang): string {
  if (veg >= heads) return t(lang, "allVeg");
  if (veg <= 0) return t(lang, "allNonVeg");
  return `${heads - veg} ${t(lang, "nonVegShort")}, ${veg} ${t(lang, "veg")}`;
}

/** Veg or non-veg, when the invitation is for one person. */
export function FoodPick({ nonveg, onChange, lang }: { nonveg: boolean; onChange: (nonveg: boolean) => void; lang: Lang }) {
  return (
    <div role="group" aria-label={t(lang, "whatEat")}>
      <p className="mb-2 font-bold">{t(lang, "whatEat")}</p>
      <div className="grid grid-cols-2 gap-2">
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={nonveg === v}
            onClick={() => onChange(v)}
            className={`min-h-[54px] rounded-[14px] border-2 px-2 font-bold leading-tight ${nonveg === v ? "border-maroon bg-maroon text-white" : "border-sand bg-white text-ink-e hover:border-maroon"}`}
          >
            {t(lang, v ? "eatNonVeg" : "eatVeg")}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "This invitation is only for you." Nothing until the host has chosen. */
export function ForPill({ inviteFor, lang, className = "" }: { inviteFor?: InviteFor | null; lang: Lang; className?: string }) {
  if (!inviteFor) return null;
  return <p className={`mx-auto w-fit rounded-[18px] bg-haldi-soft px-3.5 py-1.5 text-center text-[15px] font-bold text-ink-e ${className}`}>{t(lang, inviteFor === "person" ? "forPerson" : "forFamily")}</p>;
}

/** The host has since opened the invitation to the whole family: above the form they answer again with. */
export function NowFamily({ lang }: { lang: Lang }) {
  return (
    <div role="status" className="mx-4 mt-3.5 rounded-[14px] border border-sky bg-haldi-soft px-4 py-3">
      <h2 className={`${heading} text-xl leading-[1.3]`}>{t(lang, "nowFamily")}</h2>
      <p>{t(lang, "nowFamilyText")}</p>
    </div>
  );
}
