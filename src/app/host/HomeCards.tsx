import Link from "next/link";
import { Check } from "lucide-react";

/** The things to act on under the function cards on Home: a line, a detail and one button. */
export function ActionCard({
  title,
  detail,
  href,
  action,
  primary = false,
}: {
  title: string;
  detail: string;
  href: string;
  action: string;
  primary?: boolean;
}) {
  return (
    <section className="flex flex-col rounded-[20px] border border-line bg-sand-soft p-[18px] lg:p-[22px]">
      <h2 className="wrap-names text-base font-semibold text-ink">{title}</h2>
      <p className="wrap-names mt-1 text-sm text-ink-soft">{detail}</p>
      <span className="min-h-3 flex-1" aria-hidden="true" />
      <Link href={href} className={`btn btn-sm ${primary ? "btn-primary" : "border-line bg-card text-ink hover:bg-paper"}`}>
        {action}
      </Link>
    </section>
  );
}

export interface Step {
  title: string;
  detail: string;
  done?: boolean;
  href?: string;
  action?: string;
}

/** A new event, before any guest is on the list. */
export function FirstSteps({ steps }: { steps: Step[] }) {
  return (
    <section aria-labelledby="first-steps" className="card p-[18px] sm:p-[22px]">
      <h2 id="first-steps" className="font-display text-[1.25rem] text-ink">
        {steps.length === 4 ? "Four" : "Three"} steps to a headcount
      </h2>
      <ol className="mt-3 divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold ${
                s.done ? "bg-kumkum text-white" : "bg-kumkum-soft text-kumkum"
              }`}
            >
              {s.done ? <Check className="h-5 w-5" aria-label="Done" /> : i + 1}
            </span>
            <span className="min-w-0 flex-1 basis-48">
              <span className="block font-semibold text-ink">{s.title}</span>
              <span className="block text-sm text-ink-soft">{s.detail}</span>
            </span>
            {s.href && s.action && (
              <Link href={s.href} className="btn btn-secondary btn-sm">
                {s.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
