/** A family's emails: one, or two with a comma between. */
export default function EmailField({ value = [] }: { value?: string[] }) {
  return (
    <label className="block min-w-0">
      <span className="label">
        Email <span className="font-normal text-ink-soft">(optional)</span>
      </span>
      {/* Not type="email": it refuses two. */}
      <input name="email" type="text" inputMode="email" autoCapitalize="none" autoComplete="off" defaultValue={value.join(", ")} className="input" placeholder="name@example.com" />
      <span className="hint mt-1 block">With this saved, they go straight in from the group link. For two people, put a comma between.</span>
    </label>
  );
}
