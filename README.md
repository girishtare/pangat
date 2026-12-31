# Pangat

Know who is really coming. Guests reply through a personal link or QR code; the host sees a headcount per function.

Live at https://pangat-tau.vercel.app (Vercel project `pangat`, functions in Mumbai `bom1`, next to the Supabase database), deployed on every push to `main`. It runs against Supabase; the sample wedding was removed from the live database on 10 Nov (`supabase/seed/demo_wedding.sql` recreates it for testing). Project context for Claude Code is in `CLAUDE.md`.

## Run it

```
npm install
npm run dev
```

Open http://localhost:3000. With no `.env.local`, the app runs in **demo mode**: a sample wedding with eight households, held in memory and reset on restart. The home page links to each guest page and to the host dashboard.

Other commands: `npm test`, `npm run typecheck`, `npm run build`. Do not run these on the owner's Windows PC (see CLAUDE.md); GitHub Actions runs them on every push.

## What is built

Every feature, tab by tab: [`docs/wedding-features.md`](docs/wedding-features.md). Where things live:

- **Guest pages**: `/r/<token>` (reply page), `/r/<token>/card` (invitation card), and the short links `/i/<code>` and `/i/<code>/mr|en` used in WhatsApp messages. The language a guest picks is remembered per household (cookie `pangat_lang_hh`).
- **Accounts**: `/host/login`, `/host/signup`, `/host/forgot`. Email links land on `/auth/confirm`, Google on `/auth/callback`. One-time Supabase, Gmail and Google setup: `docs/auth-setup.md`.
- **Host pages**: `/host` (your events), `/host/contacts` (the host's own contacts and groups, added to any event from its guest list), `/host/new` (create an event; weddings only) and `/host/e/<event>` with Dashboard, Guest list, Slips, WhatsApp and To-do for every host, and Caterer numbers, Expenses (on events other than weddings the cost can be split between families, with advances), Event settings and Admin for the owner only.
- **Access**: hosts read with their own session, so row-level security limits a one-side co-owner to their side. Writes, and everything guests do, go through server code with the service-role key.
- **Logic**: forecast, validation, guest-list import, expenses and the rest in `src/lib`, with tests in `tests`. The Supabase data layer is in `src/lib/store`.
- **Database schema**: `supabase/migrations`.
- **Links and QR codes** point at `PANGAT_PUBLIC_URL`, else Vercel's production domain.

Birthdays, housewarmings, get-togethers and trips over several days can be created too. Friends invited to a get-together or trip can sign in (Google or a code by email) to see who's coming and the shared costs, and add what they paid; one link can be posted to a whole group, and anyone whose email the host has saved goes straight in. The remaining kinds have only their database groundwork so far (migration 0035); the briefs are in `docs/features/event-kinds/`. What has been tested live is under "Verification status" in `CLAUDE.md`.

## Connecting Supabase

1. Create a project. In the SQL editor run every file in `supabase/migrations`, in number order. `0033_keep_warm.sql` sets up a scheduled job that calls the production site: check its addresses first if this isn't the live project. For testing only, `supabase/seed/demo_wedding.sql` loads the sample wedding; re-running it clears all replies but keeps host links.
2. Set up sign-in as in `docs/auth-setup.md` (sign-ups on, email confirmation on, site address, Gmail, Google).
3. Set these in Vercel (Project → Settings → Environment Variables, Production), then redeploy:
   - `SUPABASE_URL`: the project URL.
   - `SUPABASE_PUBLISHABLE_KEY`: the publishable (anon) key. Used only for host sessions; row-level security applies.
   - `SUPABASE_SERVICE_ROLE_KEY`: the secret key. Mark it **Sensitive**. Server-only; bypasses row-level security.
   - `SMTP_USER`, `SMTP_PASS` (optional): the Gmail address and its app password (the same pair as Supabase's SMTP settings). Mark `SMTP_PASS` **Sensitive**. Pangat uses them to email someone who already has an account when they're added as a co-owner (new people get Supabase's invitation email). Unset: no such email; the invite pop-up offers a WhatsApp message instead. `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` default to Gmail (smtp.gmail.com, 465, "Pangat <SMTP_USER>").
   - `GEMINI_API_KEY` (optional, **Sensitive**): a Google Gemini API key from aistudio.google.com. Powers the **Suggest** button next to every Marathi name field (event, functions, households): the model writes the Marathi from the English (names spelt in Devanagari, words like Haldi translated), fills the field, and the host checks it before saving. Model `gemini-3.8-flash` (low thinking). On Google's free tier Google may use what is sent (household names) to improve its products and people may review it; turn on billing for the key's Google Cloud project to stop that (cost is pennies). Setup: AI Studio → Get API key → Create API key (new project `pangat`); optionally Set up billing on that project and a budget alert; then add the key in Vercel (Production, Sensitive) and redeploy, since new variables apply only from the next deploy.
   - `ANTHROPIC_API_KEY` (optional, **Sensitive**): Claude instead of Gemini (used only when `GEMINI_API_KEY` is unset). With neither key the button says suggestions aren't set up.

   Leave both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` unset to run in demo mode. None of these use the `NEXT_PUBLIC_` prefix: no browser code talks to Supabase.

## Deleting an event

The owner opens **Event settings → Event details → Delete this event**. A warning says it can't be recovered; **Yes, delete the event** starts a 5-second countdown shown on both buttons, and Cancel (or Escape) stops it. At 0 the event and everything in it (functions, households, replies, slips, WhatsApp records, tasks, people helping, caterer numbers, co-owner links) is deleted in one statement. People's Pangat accounts stay.

## Adding a co-owner

The event's owner opens **Event settings → Owner and co-owners → Invite co-owner** and enters the person's full name, email, mobile and side (both sides, the bride's or the groom's). New people get Supabase's invitation email to set a password; someone who already has a Pangat account is added at once and gets a short email from Pangat (needs `SMTP_USER` and `SMTP_PASS`). Either way they can sign in with Google using that address, and the pop-up offers a WhatsApp message to them. Up to 3 per side; a co-owner of both sides counts on each. The pencil next to Remove edits a host's name, mobile and side. Someone invited before who never signed in gets a fresh Supabase invitation when invited again, and **Send again** (next to "Invited, not signed in yet") resends it. **Remove** takes away their access, emails them (needs `SMTP_USER` and `SMTP_PASS`) and deletes their Pangat account if they host no other event and nothing they recorded (WhatsApp sends, effort log, tasks, caterer numbers) points at it; otherwise the account stays, with no access.

