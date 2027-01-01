"use server";

import { redirect } from "next/navigation";
import { signedInUser } from "@/lib/host";
import { sendCardMail } from "@/lib/mail";
import { publicBaseUrl } from "@/lib/site";
import { deleteAccount } from "@/lib/store/account";
import { hostClient } from "@/lib/supabase/session";

export type Answer = { error: string };

/** Deletes the signed-in person's own account. `to`: event id to who takes it over, null = delete it. */
export async function deleteMyAccount(word: string, to: Record<string, string | null>): Promise<Answer> {
  if (String(word).trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const who = await signedInUser();
  if (!who.ok) return { error: "Please sign in again." };
  const failed = { error: "Something went wrong and your login is still there. Please try again." };
  // Asks Supabase, not just the cookie: the email must be today's, and proved.
  const { data, error } = await who.client.auth.getUser();
  if (error || !data.user.email || data.user.id !== who.userId) return { error: "Please sign in again." };
  try {
    const r = await deleteAccount(who.userId, data.user.email, to && typeof to === "object" ? to : {});
    if (r === "changed") return { error: "Something about your events has just changed. Reload this page and check it again." };
    const base = await publicBaseUrl();
    await Promise.all(
      r.passed.map(({ event, heir }) =>
        sendCardMail(heir.email, `You’re now the owner of ${event.name} on Pangat`, {
          badge: "Event access",
          heading: "You’re now the owner",
          greeting: `Hi ${heir.name.includes("@") ? "there" : heir.name},`,
          paragraphs: [`The owner of ${event.name} has deleted their Pangat account and passed the event to you.`, "You can now change its settings and see its costs."],
          event: { name: event.name, role: "Owner" },
          button: { label: "Open the event", url: `${base}/host/e/${event.slug}` },
          footnote: "You were a co-owner of this event.",
          siteUrl: base,
        }),
      ),
    );
  } catch (err) {
    console.error("account not deleted", err);
    return failed;
  }
  // The login is gone; this clears it from the browser.
  await (await hostClient())?.auth.signOut({ scope: "local" }).catch(() => {});
  redirect("/account/delete?done=1");
}
