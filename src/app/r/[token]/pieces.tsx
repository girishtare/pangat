import { CircleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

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
