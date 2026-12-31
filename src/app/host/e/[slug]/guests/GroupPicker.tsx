"use client";

import { useState, useTransition } from "react";
import { addGroup } from "./groupActions";

export interface GroupChoice {
  id: string;
  name: string;
}

/** A family's group as buttons; the owner can add one in place (6 at most). */
export default function GroupPicker({
  slug,
  groups,
  selected,
  isOwner,
  legend = "Group",
}: {
  slug: string;
  groups: GroupChoice[];
  /** Picked until the host picks one themselves. */
  selected: string | null;
  isOwner: boolean;
  legend?: string;
}) {
  const [picked, setValue] = useState<string | null>(null);
  const value = picked ?? selected ?? "";
  const [added, setAdded] = useState<GroupChoice[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const all = [...groups, ...added.filter((a) => !groups.some((g) => g.id === a.id))];

  const save = () =>
    start(async () => {
      const r = await addGroup(slug, name);
      if (!r.ok) return setError(r.message);
      setAdded((list) => [...list, r.group]);
      setValue(r.group.id);
      setName("");
      setOpen(false);
      setError(null);
    });

  return (
    <fieldset className="min-w-0">
      <legend className="label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {[{ id: "", name: "None" }, ...all].map((g) => (
          <label key={g.id || "none"} className="choice relative min-h-11">
            <input type="radio" name="group" value={g.id} checked={value === g.id} onChange={() => setValue(g.id)} /> {g.name}
          </label>
        ))}
        {isOwner && !open && all.length < 6 && (
          <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary min-h-11">
            + New group
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2">
          <div className="flex flex-wrap gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              // Enter adds the group; it must not save the family.
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  save();
                }
              }}
              maxLength={60}
              aria-label="New group's name"
              className="input min-w-0 flex-[1_1_12rem]"
              autoFocus
            />
            <button type="button" onClick={save} disabled={pending} className="btn btn-primary min-h-11">
              {pending ? "Adding…" : "Add it"}
            </button>
            <button type="button" onClick={() => (setOpen(false), setError(null))} className="btn btn-secondary min-h-11">
              Cancel
            </button>
          </div>
          <p className="hint mt-1">
            {all.length + 1} of 6 groups used after this. Only the owner can add groups.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
