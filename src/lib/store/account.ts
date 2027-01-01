import "server-only";
import { admin, deleteEvent, listHosts } from "./admin";

// Deleting your own account (owner, 1 Jan 2027). Rules: CLAUDE.md item 16.

/** An event the person owns, and what would go with it. */
export interface OwnedEvent {
  id: string;
  slug: string;
  name: string;
  kind: string;
  /** Co-owners who have signed in, so they can take over. */
  heirs: { id: string; name: string; email: string }[];
  /** Co-owners who haven't accepted their invitation yet. */
  notYet: string[];
  families: number;
  replied: number;
  expenses: number;
}

export interface AccountPlan {
  owned: OwnedEvent[];
  /** Events they only help with. */
  helping: string[];
  invited: { event: string; family: string }[];
  contacts: number;
}

const ok = <T extends { error: { message: string } | null }>(r: T): T => {
  if (r.error) throw new Error(`account lookup failed: ${r.error.message}`);
  return r;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function accountPlan(userId: string): Promise<AccountPlan> {
  const db = admin();
  const [hosting, invited, contacts] = await Promise.all([
    db.from("hosts").select("role, events(id, slug, name_en, kind)").eq("user_id", userId),
    db.from("guest_members").select("events(name_en), households(name_en)").eq("user_id", userId).eq("status", "in"),
    db.from("contacts").select("id", { count: "exact", head: true }).eq("owner_id", userId),
  ]);
  const rows = (ok(hosting).data ?? []) as any[];
  const owned = await Promise.all(
    rows
      .filter((h) => h.role === "owner")
      .map(async ({ events: e }): Promise<OwnedEvent> => {
        const count = (q: any) => q.then((r: any) => ok(r).count ?? 0) as Promise<number>;
        const [hosts, families, replied, expenses] = await Promise.all([
          listHosts(e.id),
          count(db.from("households").select("id", { count: "exact", head: true }).eq("event_id", e.id)),
          count(db.from("households").select("id, responses!inner(household_id)", { count: "exact", head: true }).eq("event_id", e.id)),
          count(db.from(e.kind === "wedding" ? "expenses" : "shared_expenses").select("id", { count: "exact", head: true }).eq("event_id", e.id)),
        ]);
        const others = hosts.filter((h) => h.role === "co_owner");
        return {
          id: e.id,
          slug: e.slug,
          name: e.name_en,
          kind: e.kind,
          heirs: others.filter((h) => h.confirmed).map((h) => ({ id: h.userId, name: h.displayName, email: h.email })),
          notYet: others.filter((h) => !h.confirmed).map((h) => h.displayName),
          families,
          replied,
          expenses,
        };
      }),
  );
  return {
    owned: owned.sort((a, b) => a.name.localeCompare(b.name)),
    helping: rows.filter((h) => h.role !== "owner").map((h) => h.events.name_en as string).sort(),
    invited: ((ok(invited).data ?? []) as any[]).map((m) => ({ event: m.events.name_en, family: m.households.name_en })),
    contacts: ok(contacts).count ?? 0,
  };
}

/**
 * Deletes the account. `to`: for every owned event, who takes over, or null to
 * delete it. "changed": that no longer matches what they own, so nothing was
 * done. Safe to run again after a failure part of the way through.
 */
export async function deleteAccount(userId: string, email: string, to: Record<string, string | null>): Promise<{ ok: true; passed: { event: OwnedEvent; heir: OwnedEvent["heirs"][number] }[] } | "changed"> {
  const { owned } = await accountPlan(userId);
  if (owned.length !== Object.keys(to).length) return "changed";
  const passed: { event: OwnedEvent; heir: OwnedEvent["heirs"][number] }[] = [];
  for (const event of owned) {
    if (!(event.id in to)) return "changed";
    if (to[event.id] === null) continue;
    const heir = event.heirs.find((h) => h.id === to[event.id]);
    if (!heir) return "changed";
    passed.push({ event, heir });
  }
  for (const e of owned) if (to[e.id] === null) await deleteEvent(e.id);
  const { error } = await admin().rpc("delete_account_data", { p_user: userId, p_email: email, p_to: Object.fromEntries(passed.map((p) => [p.event.id, p.heir.id])) });
  if (error?.message.includes("changed_meanwhile")) return "changed";
  if (error) throw new Error(`deleting the account's data failed: ${error.message}`);
  const { error: authError } = await admin().auth.admin.deleteUser(userId);
  if (authError) throw new Error(`deleting the login failed: ${authError.message}`);
  return { ok: true, passed };
}
