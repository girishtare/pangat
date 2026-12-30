import { hostGate } from "@/lib/host";
import { Alert, PageHeader, Section } from "../../../../ui/kit";
import { EventShell, GateMessage } from "../../../HostChrome";
import { ClearReplies } from "./ClearReplies";
import { replyRows } from "./replyRows";

export const dynamic = "force-dynamic";

export default async function Admin({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await hostGate(slug);
  if (!gate.ok) {
    if (gate.reason === "demo") {
      return (
        <main className="mx-auto max-w-lg px-4 py-16">
          <Alert tone="info">Admin needs a database, so it isn&apos;t available in demo mode.</Alert>
        </main>
      );
    }
    return <GateMessage gate={gate} title="Admin" />;
  }
  const { host } = gate;

  if (host.role !== "owner") {
    return (
      <EventShell host={host} current="admin">
        <PageHeader title="Admin" />
        <Alert tone="info">Only the event&apos;s owner can open Admin.</Alert>
      </EventShell>
    );
  }

  const rows = await replyRows(host);

  return (
    <EventShell host={host} current="admin">
      <PageHeader title="Admin" subtitle="Only you, the event's owner, can see this page." />
      <Section
        title="Clear a reply"
        subtitle="For test replies and mistakes. It deletes the household's reply and its history, so they count as waiting again. Their link, QR code and short code keep working. Numbers already frozen on Caterer numbers don't change."
      >
        <ClearReplies slug={slug} rows={rows} />
      </Section>
    </EventShell>
  );
}
