# Supabase email templates

Supabase sends the sign-in emails (invitation, confirm signup, reset password).
Their look is set in the Supabase dashboard, not in code. These files are the
source for what goes there.

## Invite user (co-owner invitation)

Pangat normally sends the invitation itself, in its own design: Supabase makes
the sign-in link (no email) and Pangat emails it through Gmail
(`SMTP_USER`/`SMTP_PASS`). Supabase's own invitation email, with this template,
is only the fallback: when Pangat's email isn't set up or fails. Paste it anyway
so the fallback looks the same and its link goes through `/auth/confirm`.

`invite.html` is generated from Pangat's email design (`src/lib/emailDesign.ts`):

    node scripts/build-email-templates.ts

To use it:

1. Supabase dashboard → project **pangat** → **Authentication** → **Emails** → **Invite user**.
2. **Subject:** `Your Pangat co-owner invitation`
3. **Body:** select all, delete, and paste the whole of `invite.html`.
4. **Save**.

Pangat fills these when it sends an invitation (`sendInvite` in `src/lib/store/admin.ts`):
`.Data.full_name`, `.Data.invited_by`, `.Data.event_name`, `.Data.role_label`.
Each has a fallback in the template, so an invitation sent another way still reads well.

## Magic link or OTP, and Confirm sign up (friends' six digits)

Friends sign in with six digits by email (31 Dec, migration 0042). Supabase picks
the template: **Confirm sign up** the first time someone uses their email, **Magic
link or OTP** after that. Until both hold these files, the email carries a link
instead of the digits and friends can't finish signing in by email (Google works).

The same script writes both files. In **Authentication** → **Emails**:

| Template | Subject | Body |
|---|---|---|
| Magic link or OTP | `Your Pangat code: {{ .Token }}` | all of `magic-link.html` |
| Confirm sign up | `Your Pangat sign-in` | all of `confirm.html` |

`confirm.html` shows the digits to friends (`.Data.friend`) and the usual Confirm
button to someone who created an account with a password.
