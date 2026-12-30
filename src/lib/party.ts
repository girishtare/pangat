// Home for events other than weddings (stage 2 of docs/features/event-kinds):
// the headline and the list of families still to reply. A wedding has its own.

export interface WaitingInput {
  id: string;
  groupId: string | null;
  /** Invited functions, and those replied to. */
  functionIds: string[];
  replied: string[];
  mobile: string | null;
  invited: boolean;
}

export type WaitingAction = "invite" | "remind" | "mobile";

export interface Waiting<T> {
  family: T;
  state: string;
  action: WaitingAction;
}

/** Families with a function still unanswered, and the one thing to do about each. */
export function waitingFamilies<T extends WaitingInput>(families: T[], groupId: string | null): Waiting<T>[] {
  return families
    .filter((f) => (!groupId || f.groupId === groupId) && f.replied.length < f.functionIds.length)
    .map((family) => {
      if (!family.mobile) return { family, state: "No mobile saved", action: "mobile" as const };
      if (family.replied.length > 0) return { family, state: "Replied in part", action: "remind" as const };
      return family.invited
        ? { family, state: "Invited, no reply", action: "remind" as const }
        : { family, state: "Not invited yet", action: "invite" as const };
    });
}

export interface HeadlineFunction {
  name: string;
  catered: boolean;
  expected: number;
}

/**
 * "Expect 25 at the party". With more than one function, the one with food that
 * expects the most people speaks for the event: "Expect 19 for lunch".
 */
export function partyHeadline(functions: HeadlineFunction[], over: boolean): string {
  const fed = functions.filter((f) => f.catered);
  const top = (fed.length ? fed : functions).reduce((a, b) => (b.expected > a.expected ? b : a));
  const name = top.name.trim().toLowerCase();
  const where = top.catered && name !== "party" ? `for ${name}` : `at the ${name}`;
  const n = top.expected.toLocaleString("en-IN");
  return over ? `${n} ${top.expected === 1 ? "was" : "were"} expected ${where}` : `Expect ${n} ${where}`;
}
