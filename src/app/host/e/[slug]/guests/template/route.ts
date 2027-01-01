import { hostGate } from "@/lib/host";
import { hasFriends } from "@/lib/friends";
import { SECOND_LANGUAGES } from "@/lib/languages";
import { buildGuestTemplate, buildPartyTemplate } from "@/lib/template";

export const dynamic = "force-dynamic";

/** The guest-list Excel template for this event, with its functions in the dropdown. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await hostGate(slug);
  if (!gate.ok) {
    return new Response("Sign in as a host of this event to download the template.", {
      status: gate.reason === "signed_out" ? 401 : 403,
    });
  }
  const { host } = gate;
  const eventName = host.event.name;
  // A trip has no function columns: every family is invited to all of it.
  const functions = host.event.kind === "trip" ? [] : host.functions.map((f) => f.name);
  const file =
    host.event.kind === "wedding"
      ? await buildGuestTemplate({ eventName, functions, hostSide: host.side, englishOnly: !host.event.secondLang })
      : await buildPartyTemplate({ eventName, functions, groups: host.event.groups.map((g) => g.name.en), emails: hasFriends(host.event.kind), one: host.event.inviteFor === "person", englishOnly: !host.event.secondLang, secondName: SECOND_LANGUAGES[host.event.secondLang ?? "mr"].name });
  const side = host.side ? `-${host.side}` : "";
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="pangat-guests-${slug}${side}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
