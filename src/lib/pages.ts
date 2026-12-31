// Which host pages an event has (stage 2 of docs/features/event-kinds). A wedding
// has them all unless switched off; other kinds have Home, Guests, Money
// (Expenses) and Event settings, until their own stages.

export interface PageSwitches {
  kind: string;
  useSlips: boolean;
  useNumbers: boolean;
  useExpenses: boolean;
}

export function pageShown(event: PageSwitches, page: string): boolean {
  const wedding = event.kind === "wedding";
  if (page === "slips") return wedding && event.useSlips;
  if (page === "numbers") return wedding && event.useNumbers;
  // Every kind has Expenses (owner, 31 Dec). Events of the other kinds made before then were
  // saved with it switched off, and there is no switch to turn it on, so it isn't read for them.
  if (page === "expenses") return !wedding || event.useExpenses;
  if (page === "todo") return wedding;
  // "Clear a reply" is a section of Event settings on other kinds.
  if (page === "admin") return wedding;
  return true;
}
