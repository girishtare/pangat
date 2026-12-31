import { redirect } from "next/navigation";
import { signedInUser } from "@/lib/host";
import { loadContacts } from "@/lib/store/contacts";
import AccountHeader from "../AccountHeader";
import ContactsBoard from "./ContactsBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contacts · Pangat" };

/** The host's own contacts and groups, for every event (owner, 31 Dec). Nobody else sees them. */
export default async function ContactsPage() {
  const who = await signedInUser();
  // Signed out, or demo mode: /host says what to do.
  if (!who.ok) redirect("/host");
  const { contacts, groups } = await loadContacts(who.client);
  return (
    <div className="min-h-screen">
      <AccountHeader current="contacts" email={who.email} />
      <main className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 sm:pt-7">
        <ContactsBoard contacts={contacts} groups={groups} />
      </main>
    </div>
  );
}
