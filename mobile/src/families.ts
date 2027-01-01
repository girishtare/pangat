import type { AppFamily, AppHostEvent } from "@lib/appApi";
import { whenLine } from "@lib/friends";
import type { InviteFact } from "@lib/types";

export type State = "coming" | "waiting" | "no";

export interface FamilyReply {
  state: State;
  /** Most people on any one day or function. */
  heads: number;
  nonveg: number;
  /** "All three days", "Lunch and Dinner"; null when there is only one. */
  when: string | null;
  facts: InviteFact[];
  /** Something is still unanswered. */
  partly: boolean;
}

/** What a family has answered, over everything they are invited to. */
export function replyOf(e: AppHostEvent, f: AppFamily): FamilyReply {
  const facts = e.functions.flatMap((fn) => e.facts.filter((x) => x.functionId === fn.id && x.householdId === f.id));
  const yes = facts.filter((x) => x.status === "yes" && x.heads > 0);
  const partly = facts.some((x) => x.status === "pending");
  return {
    state: yes.length ? "coming" : partly || !facts.length ? "waiting" : "no",
    heads: Math.max(0, ...yes.map((x) => x.heads)),
    nonveg: Math.max(0, ...yes.map((x) => x.nonveg)),
    when: whenLine(
      facts.map((x) => ({ name: e.functions.find((fn) => fn.id === x.functionId)!.name, heads: x.status === "yes" ? x.heads : 0 })),
      e.kind === "trip",
    ),
    facts,
    partly: partly && facts.some((x) => x.status !== "pending"),
  };
}

export const asksVeg = (e: AppHostEvent) => e.functions.some((f) => f.catered && !f.vegOnly);
export const invitedLine = (f: AppFamily) => (!f.mobile ? "No mobile saved" : f.invited ? "Invited, no reply" : "Not invited yet");
