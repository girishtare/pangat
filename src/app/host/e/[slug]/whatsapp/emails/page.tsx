import Link from "next/link";
import { notFound } from "next/navigation";
import { hasFriends } from "@/lib/friends";
import { hostGate } from "@/lib/host";
import { listGuests } from "@/lib/store/supabase";
import { PageHeader } from "../../../../../ui/kit";
import { EventShell, GateMessage } from "../../../../HostChrome";
import EmailList from "./EmailList";

export const dynamic = "force-dynamic";

/** Guests' emails: a box for each family. The owner's. */
export default async function GuestEmails({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await hostGate(slug);
  if (!gate.ok) return <GateMessage gate={gate} title="Guests’ emails" />;
  const { host } = gate;
  if (!host.canManage || !hasFriends(host.event.kind)) notFound();
  const families = (await listGuests(host.client, host.event.id)).sort((a, b) => a.nameEn.localeCompare(b.nameEn, "en", { sensitivity: "base", numeric: true }));
  return (
    <EventShell host={host} current="whatsapp">
      <Link href={`/host/e/${slug}/whatsapp`} className="inline-flex min-h-11 items-center font-semibold text-kumkum underline underline-offset-2">
        ‹ Invitations
      </Link>
      <PageHeader title="Guests’ emails" />
      <EmailList slug={slug} families={families.map((f) => ({ id: f.id, name: f.nameEn, value: f.emails.join(", ") }))} />
    </EventShell>
  );
}
