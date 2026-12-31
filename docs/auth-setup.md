# Sign-up setup (Supabase, Google, email)

Pangat's code for sign-up is in place; these settings live outside the code
and must be done once, by the owner. Project: Supabase `pangat`
(ref `sibsiwicyoawdysgqeft`). Site: https://pangat-tau.vercel.app

## 1. Supabase: allow sign-ups and set the site address

Authentication → Sign In / Providers → Email:
- **Allow new users to sign up**: on
- **Confirm email**: on

Authentication → URL Configuration:
- **Site URL**: `https://pangat-tau.vercel.app`
- **Redirect URLs**: add `https://pangat-tau.vercel.app/**`

## 2. Email sending: Gmail for now

Supabase's own mailer only reaches members of your Supabase team, about two
emails an hour. For the pilot, send through your own Gmail account (decided
10 Nov; no domain needed). Emails will come from your Gmail address.

1. Google Account → Security → turn on **2-Step Verification** (required for
   the next step).
2. Google Account → search "App passwords" (myaccount.google.com/apppasswords)
   → create one named "Pangat". Google shows a 16-character password once:
   copy it. Treat it like a password; don't paste it anywhere else.
3. Supabase → Authentication → Emails → SMTP Settings → enable custom SMTP:
   - Sender email: your Gmail address
   - Sender name: `Pangat`
   - Host `smtp.gmail.com`, port `465`
   - Username: your Gmail address
   - Password: the 16-character app password
4. Authentication → Rate Limits: "emails sent per hour" to about 30.

Limits: Gmail allows roughly 500 emails a day from a personal account and may
pause sending that looks like bulk mail. Plenty for one wedding's hosts; not
for a product.

**Later, for commercial launch:** buy a domain, then switch to Resend
(resend.com → add and verify the domain → API key → SMTP host
`smtp.resend.com`, port 465, username `resend`, password = API key, sender
`noreply@<domain>`). Also set `PANGAT_PUBLIC_URL` and the Supabase Site URL
to the domain. Buy it before slips are printed if the QR codes should show it.

## 3. Email templates (links that work on phones)

Authentication → Emails → Templates. Replace the link in each with these, so
the link is checked on Pangat's server (works even when the email opens in a
different app from the one used to sign up):

**Confirm signup**: since friends sign in with a code (31 Dec) this is `supabase/templates/confirm.html`, and
**Magic link or OTP** is `supabase/templates/magic-link.html` (see `supabase/templates/README.md`). The first version was:
```html
<h2>Confirm your Pangat account</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/host">Confirm my email</a></p>
```

**Invite user** (co-owners)
```html
<h2>You've been added to an event on Pangat</h2>
<p>You are now a co-owner. Set your password to start:</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite">Accept and set a password</a></p>
<p>Or sign in with Google using this email address.</p>
```

**Reset password**
```html
<h2>Choose a new Pangat password</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
```

## 4. Google sign-in

1. Google Cloud Console → create a project (e.g. "Pangat").
2. APIs & Services → OAuth consent screen: External; app name Pangat; your
   support email; add the domain if you have one. Publish the app (otherwise
   only test users can sign in).
3. Credentials → Create credentials → OAuth client ID → Web application:
   - Authorised redirect URI:
     `https://sibsiwicyoawdysgqeft.supabase.co/auth/v1/callback`
4. Copy the Client ID and Client secret.
5. Supabase → Authentication → Sign In / Providers → Google: enable, paste
   them, save.

## 5. Before charging anyone

- Vercel's free (Hobby) plan is for non-commercial use: move to Pro first.
- Supabase's free plan pauses after a week without activity: consider Pro.
- Phone-number sign-up needs an SMS provider and Indian DLT registration
  (sender ID and templates); not built yet.

## Friends' codes: limits (31 Dec)

Friends of a get-together or trip sign in with Google or a code by email. Its length is Supabase's setting
(Sign In / Providers → Email → Email OTP length); Pangat takes 6 to 10 digits.
Google sends no email. In Authentication → Rate Limits:

- **Emails sent per hour**: 100 (it starts at 30 with your own SMTP). Gmail's own
  limit is about 500 a day.
- **Sign-ups and sign-ins** and **Token verifications**: these count requests per
  IP address every 5 minutes (30 each to start). Codes are asked for by Pangat's
  server, so without help every friend shares one allowance. Either raise both to
  150, or turn on **IP address forwarding**: Pangat then passes on each visitor's
  own address (`codeClient` in `src/lib/supabase/session.ts`). Forwarding needs
  `SUPABASE_SERVICE_ROLE_KEY` in Vercel to be a new-style secret key (it starts
  with `sb_secret_`); with an older key, raise the numbers.

Pangat's own limit: 6 codes an hour from any one family's link.
