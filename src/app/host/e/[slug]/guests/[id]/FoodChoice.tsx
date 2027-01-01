"use client";

/** Veg or non-veg, for an invitation that is only for one person. */
export default function FoodChoice({ name, nonveg, onChange }: { name: string; nonveg: boolean; onChange: (nonveg: boolean) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
      <legend className="sr-only">Food</legend>
      <span className="mr-1 text-ink-soft" aria-hidden="true">
        Food:
      </span>
      {([false, true] as const).map((v) => (
        <label key={String(v)} className="choice choice-sky relative min-h-11">
          <input type="radio" name={name} checked={nonveg === v} onChange={() => onChange(v)} />
          {v ? "Non-veg" : "Veg"}
        </label>
      ))}
    </fieldset>
  );
}
