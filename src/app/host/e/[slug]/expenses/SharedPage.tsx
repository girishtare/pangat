import type { HostContext } from "@/lib/host";
import { withReplies } from "@/lib/sharedExpenses";
import { loadBook, loadFamilies, loadOwnerName } from "@/lib/store/sharedExpenses";
import { todayIst } from "@/lib/todo";
import SharedBoard from "./shared/SharedBoard";

/** Expenses of every event that isn't a wedding (owner, 31 Dec). Read as the owner: row-level security lets only them see these. */
export default async function SharedPage({ host }: { host: HostContext }) {
  const [saved, families, hostName] = await Promise.all([
    loadBook(host.client, host.event.id),
    loadFamilies(host.client, host.event.id),
    loadOwnerName(host.event.id, host.userId),
  ]);
  const days = host.functions.map((f) => todayIst(Date.parse(f.startsAt))).sort();
  return (
    <SharedBoard
      slug={host.event.slug}
      eventName={host.event.name.en}
      book={withReplies(saved, families, hostName)}
      families={families}
      functions={host.functions.map((f) => ({ id: f.id, name: f.name.en }))}
      asksVeg={host.functions.some((f) => f.catered && !f.vegOnly)}
      lastDay={days.at(-1) ?? null}
      today={todayIst()}
    />
  );
}
