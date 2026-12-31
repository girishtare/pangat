"use client";

import { useId, useRef, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { MARATHI_MAX, type SuggestKind } from "@/lib/marathi";
import { useSecondLang } from "./SecondLang";
import { useMarathiSuggest } from "./useMarathiSuggest";

/**
 * A Marathi name field with a "Suggest" button: it reads the English field of
 * the same form (`from`), asks for the Marathi and fills this field.
 * Nothing is saved until the host saves the form, so they can check and edit
 * the suggestion first; Undo puts back what was there.
 */
export function MarathiInput(props: {
  label: ReactNode;
  kind: SuggestKind;
  /** Name of the English input in the same form. */
  from: string;
  name?: string;
  defaultValue?: string | null;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const s = useMarathiSuggest();
  const second = useSecondLang();
  // Callers word their labels for Marathi.
  const label = props.label.replace("Marathi", second.name);

  function suggest() {
    const source = ref.current?.form?.elements.namedItem(props.from);
    const english = source instanceof HTMLInputElement ? source.value : "";
    s.suggest([{ kind: props.kind, english, input: ref.current }]);
  }

  return (
    <div data-mr className={props.className ?? "block"}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {/* Where the column is narrow (phones, the three-column event form), Suggest drops under the field. */}
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          ref={ref}
          name={props.name ?? "nameMr"}
          lang={second.code}
          maxLength={MARATHI_MAX[props.kind]}
          defaultValue={props.defaultValue ?? ""}
          placeholder={props.placeholder}
          className="input min-w-0 flex-[1_1_16rem]"
          aria-describedby={s.note ? `${id}-note` : undefined}
          onInput={(e) => e.isTrusted && s.canUndo && s.forgetUndo()}
        />
        <button
          type="button"
          onClick={suggest}
          disabled={s.pending}
          className="btn btn-secondary shrink-0 px-3"
          title={`Suggest the ${second.name} from the English`}
        >
          <Languages className="h-5 w-5" aria-hidden="true" />
          <span>{s.pending ? "…" : "Suggest"}</span>
          <span className="sr-only"> {second.name} from the English</span>
        </button>
      </div>
      {s.note && (
        <p id={`${id}-note`} role={s.note.ok ? "status" : "alert"} className={`mt-1 text-sm ${s.note.ok ? "text-ink-soft" : "text-danger"}`}>
          {s.note.text}{" "}
          {s.note.ok && s.canUndo && (
            <button type="button" onClick={s.undo} className="font-bold text-kumkum underline underline-offset-2">
              Undo
            </button>
          )}
        </p>
      )}
    </div>
  );
}
