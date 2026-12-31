import "server-only";
import { friendLinkText, type FriendAccess } from "@/lib/friends";
import type { HostContext } from "@/lib/host";
import { shortLink } from "@/lib/outreach";
import { chatLink } from "@/lib/sharedExpenses";
import { publicBaseUrl } from "@/lib/site";
import { listMembers, loadAccess } from "@/lib/store/friends";
import type { FamilyRow } from "./FriendSettings";

/** The owner's list of families: who has signed in, and the WhatsApp message with each family's link. */
export async function friendRows(host: HostContext): Promise<{ access: FriendAccess; families: FamilyRow[] }> {
  const [access, members, base, hh] = await Promise.all([
    loadAccess(host.event.id),
    listMembers(host.event.id),
    publicBaseUrl(),
    host.client.from("households").select("id, name_en, mobile, token, link_code").eq("event_id", host.event.id).order("name_en").range(0, 1999),
  ]);
  if (hh.error) throw new Error(`families lookup failed: ${hh.error.message}`);
  return {
    access,
    families: (hh.data ?? []).map((h) => ({
      id: h.id as string,
      name: h.name_en as string,
      send: chatLink(
        h.mobile as string | null,
        friendLinkText({ name: h.name_en, event: host.event.name.en, link: h.link_code ? shortLink(base, h.link_code) : `${base}/r/${h.token}`, list: access.list, costs: access.costs }),
      ),
      members: members.filter((m) => m.householdId === h.id).map(({ id, name, email, status }) => ({ id, name, email, status })),
    })),
  };
}
