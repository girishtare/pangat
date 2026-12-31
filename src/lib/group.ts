// One link for a group (owner, 31 Dec): everyone signs in from it. Pure logic,
// used by the pages and the server alike.

import type { EmailCard } from "./emailDesign";
import { MAX_IN_FAMILY } from "./friends";

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\s'-]/gu, " ").split(/\s+/).filter(Boolean);

export interface GuessFamily {
  id: string;
  name: string;
  /** Full names of who is already in. */
  members: string[];
}

export interface Guess {
  id: string | null;
  /** Good enough for "Confirm the likely ones". */
  sure: boolean;
  why: string;
}

/**
 * Who someone who signed in may be. Sure only when one family fits by its full
 * name, or by first name with no other surname; the same surname is offered,
 * never sure. Families with two people in have no room.
 */
export function guessFamily(name: string, families: GuessFamily[]): Guess {
  const nobody: Guess = { id: null, sure: false, why: "Nobody on your list looks like this" };
  const me = words(name);
  if (!me.length) return nobody;
  const open = families.filter((f) => f.members.length < MAX_IN_FAMILY).map((f) => ({ ...f, w: words(f.name) }));
  const only = <T,>(l: T[]) => (l.length === 1 ? l[0] : null);
  const surname = me.length > 1 ? me[me.length - 1] : null;

  const same = only(open.filter((f) => f.w.join(" ") === me.join(" ")));
  if (same) return { id: same.id, sure: same.members.length === 0, why: `Same name as ${same.name} on your list` };

  const first = only(
    open.filter((f) => f.members.length === 0 && f.w[0] === me[0] && (!surname || f.w.length < 2 || f.w[f.w.length - 1] === surname)),
  );
  // Someone else of that first name, with another surname, makes a bare "Rohit" less certain.
  if (first) return { id: first.id, sure: open.filter((f) => f.w[0] === me[0]).length === 1, why: `Same first name as ${first.name} on your list` };

  if (surname) {
    const inside = open.flatMap((f) => f.members.filter((m) => words(m).length > 1 && words(m).at(-1) === surname).map((m) => ({ f, m })));
    const near = only(inside);
    if (near) return { id: near.f.id, sure: false, why: `Same surname as ${near.m}, who is already in` };
    const kin = only(open.filter((f) => f.w.length > 1 && f.w[f.w.length - 1] === surname));
    if (kin) return { id: kin.id, sure: false, why: `Same surname as ${kin.name} on your list` };
  }
  return nobody;
}

/** What the host posts in the group. */
export const groupLinkText = (o: { event: string; when: string | null; link: string }): string =>
  `${o.event}\n${o.when ? `${o.when}. ` : ""}Are you coming?\nSign in to see it and reply:\n${o.link}`;

/** The one email about everyone waiting. */
export function groupNotice(o: { event: string; waiting: { name: string; guess: Guess; family: string | null }[]; url: string }): { subject: string; card: EmailCard } {
  const n = o.waiting.length;
  const line = (w: (typeof o.waiting)[number]) => `${w.name}, ${!w.family ? "not on your list" : w.guess.sure ? `looks like ${w.family}` : `may be in ${w.family}’s family`}`;
  const shown = o.waiting.slice(0, 10).map(line);
  if (n > shown.length) shown.push(`and ${n - shown.length} more`);
  return {
    subject: `${n} ${n === 1 ? "person" : "people"} to check for ${o.event}`,
    card: {
      badge: "Your guests",
      heading: `${n} ${n === 1 ? "person" : "people"} to check for ${o.event}`,
      greeting: "Hello,",
      paragraphs: ["They signed in from your group link with an email you haven’t saved:", ...shown],
      button: { label: "Check who they are", url: o.url },
      footnote: "They see nothing but the event’s name and date until you say who they are.",
      siteUrl: new URL(o.url).origin,
    },
  };
}
