import type { HostContext } from "@/lib/host";
import { hasFriends } from "@/lib/friends";
import { withReplies } from "@/lib/sharedExpenses";
import { loadAccess } from "@/lib/store/friends";
import { loadBook, loadFamilies, loadOwnerName } from "@/lib/store/sharedExpenses";
import { daysLine } from "@/lib/trip";
import { todayIst } from "@/lib/todo";
import SharedBoard from "./shared/SharedBoard";

/** Expenses of every event that isn't a wedding (owner, 31 Dec). Read as the owner: row-level security lets only them see these. */
export default async function SharedPage({ host }: { host: HostContext }) {
  const [saved, families, hostName, access] = await Promise.all([
    loadBook(host.client, host.event.id),
    loadFamilies(host.client, host.event.id),
    loadOwnerName(host.event.id, host.userId),
    hasFriends(host.event.kind) ? loadAccess(host.event.id) : null,
  ]);
  const days = host.functions.map((f) => todayIst(Date.parse(f.startsAt))).sort();
  // A trip's functions are its days: a cost isn't tied to one, and a family's days only show as a reminder.
  const trip = host.event.kind === "trip";
  const familyDays = trip
    ? Object.fromEntries(families.filter((f) => f.coming).map((f) => [f.id, daysLine(host.functions.map((d) => ({ name: d.name.en, heads: f.heads?.[d.id] ?? 0 })))]))
    : null;
  return (
    <SharedBoard
      slug={host.event.slug}
      eventName={host.event.name.en}
      book={withReplies(saved, families, hostName, host.event.inviteFor === "person")}
      families={families}
      familyDays={familyDays}
      functions={trip ? [] : host.functions.map((f) => ({ id: f.id, name: f.name.en }))}
      asksVeg={host.functions.some((f) => f.catered && !f.vegOnly)}
      lastDay={days.at(-1) ?? null}
      today={todayIst()}
      friendsSee={!!access?.signIn && access.costs}
    />
  );
}
