// Writes Supabase's email templates (Invite user, Magic link or OTP, Confirm sign up) from Pangat's email design.
// Pangat normally sends invitations itself (src/lib/store/admin.ts, sendInvite);
// Supabase's email, with this template, is the fallback when Pangat's email
// isn't set up or fails.
//   node scripts/build-email-templates.ts
// Then paste supabase/templates/invite.html into Supabase: Authentication →
// Emails → Invite user (the subject is in supabase/templates/README.md).
// Placeholders are Supabase's Go template fields; Pangat fills .Data when it
// sends the invitation (src/lib/store/admin.ts, sendInvite).
import { writeFileSync } from "node:fs";
import { coOwnerInviteCard, emailCardHtml, type EmailCard } from "../src/lib/emailDesign.ts";

const or = (field: string, fallback: string) => `{{ if .Data.${field} }}{{ .Data.${field} }}{{ else }}${fallback}{{ end }}`;

// Pangat's own link (src/app/auth/confirm): it verifies on the server, so it
// works even when the email is opened in another browser or app.
const html = emailCardHtml(
  coOwnerInviteCard({
    fullName: or("full_name", "there"),
    invitedBy: or("invited_by", "The family"),
    eventName: or("event_name", "an event"),
    roleLabel: or("role_label", "Co-owner"),
    email: "{{ .Email }}",
    url: "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite",
    siteUrl: "{{ .SiteURL }}",
  }),
  true,
);

const write = (name: string, body: string) => {
  writeFileSync(new URL(`../supabase/templates/${name}`, import.meta.url), body);
  console.log(`wrote supabase/templates/${name}`);
};
write("invite.html", html);

// The six digits friends type to sign in (and hosts who ask for a code).
const code: EmailCard = {
  badge: "Your code",
  heading: "Your code for Pangat",
  greeting: "Hello,",
  paragraphs: [
    "Type these 6 digits where you’re signing in:",
    '<strong style="display:block;text-align:center;font-size:36px;letter-spacing:8px;">{{ .Token }}</strong>',
    "It works once, for a short time. Don’t share it with anyone.",
  ],
  footnote: "If you didn’t ask for this, you can ignore this email.",
  siteUrl: "{{ .SiteURL }}",
};
write("magic-link.html", emailCardHtml(code, true));

// The first email a new login gets. A friend signing in from their family's link
// needs the code (.Data.friend is set in src/app/friends/actions.ts); someone who
// created an account with a password needs the link, as before.
const confirm: EmailCard = {
  badge: "Confirm your email",
  heading: "Welcome to Pangat",
  greeting: "Hello,",
  paragraphs: ["Please confirm that this is your email address."],
  button: { label: "Confirm my email", url: "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/host" },
  footnote: "If you didn’t ask for this, you can ignore this email.",
  siteUrl: "{{ .SiteURL }}",
};
write("confirm.html", `{{ if .Data.friend }}${emailCardHtml(code, true)}{{ else }}${emailCardHtml(confirm, true)}{{ end }}\n`);
