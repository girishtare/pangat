# Android app

Design (Girish approved building it on 1 Jan 2027): https://claude.ai/artifact/PgkXSmEpHULVCFVHyVRjS2

## What it is

- A [Capacitor](https://capacitorjs.com/docs) app in `mobile/`: its own screens (React), shown by Android's own browser engine inside the app. It isn't the website in a frame.
- It uses the website's sums and wording from `src/lib` (imported as `@lib/…`), so the app and the website can't show different figures.
- It reads from `/api/app` on the website. It never talks to Supabase itself and holds no keys.
- Why not the others: a Kotlin app means writing and fixing everything twice; wrapping the website gives the website's look and nothing offline.

## The first version only reads

Sign in with an emailed code, Your events, Home, Guests, one family, Money, a friend's Event, Who's coming and Costs, Account (light or dark, sign out). Anything that adds or changes opens the website, where they sign in separately. The exceptions are those of opening Your events on the website: someone whose email a host has saved is let in.

Not built: making changes, Google sign-in (Google refuses it inside an app's browser engine; it needs Google's Android sign-in), notifications and Updates, Contacts, Add to calendar, inviting or reminding from the app (Call and WhatsApp open an empty chat, as a sent message wouldn't be recorded), bills, a wedding's Plan pages, Marathi and Hindi.

## Name, icon, address

- `mobile/app.config.json`: name, id, web address, version. Nothing else in the app or its Android project repeats them.
- `mobile/src/icon.png`, then `python3 make-icon.py` in `mobile/`.
- `com.pangat.trial` is a stand-in id. Settle it before the first Google Play upload: it can never change after that, and a phone treats another id as another app.
- No Google Play registration or upload until the owner has settled the name (owner, 1 Jan 2027).

## /api/app

- `code`, `verify`, `refresh`, `signout`, `events`, `events/<slug>`. Types in `src/lib/appApi.ts`, shared by both ends.
- Signing in is by a token the app keeps (`Authorization: Bearer`), never a cookie. Supabase is asked about it on every request.
- Hosts read as themselves, so row-level security applies. A friend's answer carries only what their pages on the website show: the host's switches and `forFriend` apply, and costs stay out until the host splits them.
- Installed apps can't be changed from here. Add fields; don't rename or remove them. If that can't be avoided, raise `MIN_APP`, and older apps ask for an update.

## Kept on the phone

The sign-in and the last copy of each page, in the app's private storage. Not in Android's backups. Signing out deletes them; an event they are no longer in is deleted at the next update.

## Making the file to install

1. GitHub builds it unsigned: the Android app action, on any pull request that changes `mobile/`, or by hand from the Actions tab. The newest one is also on a draft release, "App, unsigned", which only people who can change the repository see. Never publish that release.
2. Raise `versionCode` (and `versionName`) for every file given out.
3. Sign it with the trial key. **The key is never in the repository.** It is in the Claude project's files (`android/`). Without it, people must uninstall before they can update.

Tests: `npm run build` in `mobile/` (also in CI, as the app breaks if `src/lib` changes under it). The screens run in any browser with `npm run dev`, but the website only answers the app's own address, so a full test serves `dist` at `https://localhost`.
