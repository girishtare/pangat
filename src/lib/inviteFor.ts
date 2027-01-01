import { forecast, type ForecastRates } from "./forecast";
import { hasFriends } from "./friends";
import { fullestDay } from "./trip";
import type { InviteFact, InviteFor } from "./types";

// Who each invitation is for, on get-togethers and trips (owner, 1 Jan 2027):
// the whole family, or only the person invited. One choice for the whole
// event. Pure rules and wording, for the website, its server and the app.

export const INVITE_FOR: Record<InviteFor, { title: string; text: string }> = {
  family: { title: "The whole family", text: "Each reply says how many are coming." },
  person: { title: "Only the person invited", text: "Each reply counts one person. Add a partner as a separate guest." },
};
export const CHOOSE_FOR = "Choose who each invitation is for.";

export const asksFor = (kind: string) => hasFriends(kind);
export const isInviteFor = (v: unknown): v is InviteFor => v === "family" || v === "person";

/** Each entry on the guest list: a family, or one guest. */
export const entryWords = (one: boolean): [string, string] => (one ? ["guest", "guests"] : ["family", "families"]);
export const entries = (n: number, one: boolean) => `${n.toLocaleString("en-IN")} ${entryWords(one)[n === 1 ? 0 : 1]}`;

type Reply = Pick<InviteFact, "householdId" | "functionId" | "status" | "heads" | "veg" | "nonveg" | "cap">;

/** The same replies counted as one person each, as change_invite_for (migration 0046) saves them: non-veg if anyone in the yes was. */
export function asOnePerson<T extends Reply>(facts: T[], functions: { id: string; catered: boolean; vegOnly: boolean }[]): T[] {
  const meat = new Set(facts.filter((f) => f.nonveg > 0).map((f) => f.householdId));
  const food = new Map(functions.map((f) => [f.id, f]));
  return facts.map((f) => {
    if (f.status !== "yes" || f.heads < 2) return { ...f, cap: 1 };
    const fn = food.get(f.functionId);
    const nonveg = fn?.catered && !fn.vegOnly && meat.has(f.householdId) ? 1 : 0;
    return { ...f, cap: 1, heads: 1, nonveg, veg: fn?.catered ? 1 - nonveg : 0 };
  });
}

export interface ForChange {
  /** The headcount now and after; `when` names the day on a trip or the function. */
  from: number;
  to: number;
  when: string | null;
  /** Said yes for more than one: their name, what they said, and whether their food needs asking again. */
  fewer: { id: string; name: string; said: number; mixed: boolean }[];
  /** How many have said yes. */
  yes: number;
}

/** What "only the person invited" would do to the replies so far; null when nobody has replied. */
export function toOnePerson(o: { kind: string; functions: { id: string; name: string; startsAt: string; catered: boolean; vegOnly: boolean }[]; facts: Reply[]; names: Map<string, string>; rates: ForecastRates }): ForChange | null {
  if (!o.facts.some((f) => f.status !== "pending")) return null;
  const expected = (facts: Reply[]) => o.functions.map((fn) => ({ fn, expected: forecast(facts.filter((f) => f.functionId === fn.id), o.rates).expected }));
  const now = expected(o.facts);
  const then = expected(asOnePerson(o.facts, o.functions));
  // The same function for both: the one that counts most now.
  const top = now.reduce((a, b) => (b.expected > a.expected ? b : a));
  const yes = new Map<string, { said: number; mixed: boolean }>();
  for (const f of o.facts) {
    if (f.status !== "yes") continue;
    const was = yes.get(f.householdId) ?? { said: 0, mixed: false };
    yes.set(f.householdId, { said: Math.max(was.said, f.heads), mixed: was.mixed || (f.veg > 0 && f.nonveg > 0) });
  }
  return {
    from: top.expected,
    to: then.find((x) => x.fn.id === top.fn.id)!.expected,
    when: o.functions.length < 2 ? null : o.kind === "trip" ? `on ${fullestDay(now.map((x) => ({ startsAt: x.fn.startsAt, expected: x.expected }))).when}` : `at ${top.fn.name}`,
    fewer: [...yes].filter(([, v]) => v.said > 1).map(([id, v]) => ({ id, name: o.names.get(id) ?? "", ...v })).sort((a, b) => a.name.localeCompare(b.name)),
    yes: yes.size,
  };
}

/** To those the change touches, once it is made. In English, as the host's other notes are. */
export function forMessage(o: { name: string; event: string; to: InviteFor; link: string }): string {
  return o.to === "person"
    ? `Hi ${o.name}, a change for ${o.event}. Your invitation is now only for you, not the whole family. Your reply now counts one person. Please check it here: ${o.link}`
    : `Hi ${o.name}, good news for ${o.event}. Your whole family is now invited. Please tell us how many are coming: ${o.link}`;
}
