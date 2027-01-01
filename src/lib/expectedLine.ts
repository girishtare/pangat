import { forecast } from "./forecast";
import { fullestDay } from "./trip";
import type { DashboardData } from "./types";

/** "25 expected", "19 expected for lunch"; nothing until there are guests. */
export function expectedLine(kind: string, data: DashboardData | null): string | null {
  if (!data || data.facts.length === 0 || data.functions.length === 0) return null;
  const rates = { yesShowRate: data.event.yesShowRate, pendingShowRate: data.event.pendingShowRate };
  const per = data.functions.map((fn) => ({ fn, expected: forecast(data.facts.filter((x) => x.functionId === fn.id), rates).expected }));
  if (kind === "trip") {
    const day = fullestDay(per.map(({ fn, expected }) => ({ startsAt: fn.startsAt, expected })));
    return `${day.expected.toLocaleString("en-IN")} expected on ${day.when}`;
  }
  const wedding = per.find(({ fn }) => /^wedding$/i.test(fn.name.en.trim()));
  const fed = per.filter(({ fn }) => fn.catered);
  const top = wedding ?? (fed.length ? fed : per).reduce((a, b) => (b.expected > a.expected ? b : a));
  const n = `${top.expected.toLocaleString("en-IN")} expected`;
  if (wedding) return `${n} at the wedding`;
  return per.length === 1 ? n : `${n} for ${top.fn.name.en.toLowerCase()}`;
}
