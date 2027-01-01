# Android app

Design (Girish approved building it on 1 Jan 2027): https://claude.ai/artifact/PgkXSmEpHULVCFVHyVRjS2

## What it is

- A [Capacitor](https://capacitorjs.com/docs) app in `mobile/`: its own screens (React), shown by Android's own browser engine inside the app. It isn't the website in a frame.
- It uses the website's sums and wording from `src/lib` (imported as `@lib/…`), so the app and the website can't show different figures.
- It reads from and writes to `/api/app` on the website and holds no keys. The one thing it sends to Supabase itself is a bill's file, through a one-time link (`files` in `mobile/app.config.json` is the only other address it may reach).
- Why not the others: a Kotlin app means writing and fixing everything twice; wrapping the website gives the website's look and nothing offline.

## What it does

Sign in with Google or an emailed code, Your events, Home, Guests, one family, Money, a friend's Event, Who's coming and Costs, Account (light or dark, sign out). Since 0.5 it also changes replies and the guest list, since 0.6 expenses, bills, advances, payments and settling up, since 0.8 creating, setting up and deleting an event (below). Anything else that adds or changes opens the website, where they sign in separately. The exceptions are those of opening Your events on the website: someone whose email a host has saved is let in.

Owner, 1 Jan 2027: "the phone app should work as that on web". Order told to them: 0.8 events, 0.9 inviting, contacts and deleting the account, 0.10 weddings. Excel, printed slips and card files stay on the website.

Not built: changing invitations, costs in Excel, Suggest Marathi, creating or changing anything in a wedding, adding from Contacts, the phone or Excel, notifications and Updates, Contacts, Add to calendar, inviting or reminding from the app (Call and WhatsApp open an empty chat, as a sent message wouldn't be recorded), a wedding's Plan pages, Marathi and Hindi.

## Making changes (0.5; owner, 1 Jan 2027: "B", replies and the guest list first)

- A friend: their own family's reply, until replies close. A host of any kind of event but a wedding: add, edit and delete a family, and reply for one.
- Everything goes to `POST /api/app/events/<slug>/change` (`AppChange` in `src/lib/appApi.ts`) and answers with the event as it is afterwards. The host's rules are the website's own: both call `src/lib/guestChanges.ts`. Change a rule there, never in one place only.
- **Nobody's reply is silently overwritten.** A reply is sent with the `updated_at` of each part as the phone saw it. If that has moved on, nothing is saved, and the app shows what it says now with Keep that reply / Save mine instead (`saveRepliesIfSame`). A family's details are merged field by field: two hosts changing different things both keep theirs, the same thing to different values asks (`src/lib/appForms.ts`).
- **No connection: nothing is saved and nothing is kept to send later**, as by then it could undo what someone else said. What was typed stays on the screen. Going back from a form with something typed in it asks first. If only the answer got lost, saving again is safe: nothing is added or saved twice.
- The website's own pages still save over whatever is there, as before.

## Costs (0.6; owner, 1 Jan 2027: "Yes, build them next")

- Every kind of event but a wedding, like the guest list. The owner can do everything the website can except Excel; a friend pays, adds what their family paid, and changes or deletes only their own.
- The rules are in `src/lib/costChanges.ts`, which the website's pages and the app (`src/lib/appCosts.ts`) both call; what the form works out as you type is in `src/lib/costForm.ts`, used by both forms.
- **Nobody's change is silently overwritten.** An expense goes with its `version`; who's sharing is merged row by row and box by box; an advance goes with what was asked before (`src/lib/appCostForms.ts`). A save whose answer got lost can be sent again without doubling anything.
- A bill: the app asks `/api/app/events/<slug>/bill` for a one-time link and sends the file to storage. A photo is made smaller first (2,000 px). A new expense is saved first, then its bill; if only the bill fails, the app says so. The phone's camera app takes the photo, so the app has no camera permission; the original in the app's own folder is deleted at the next start. A cheap phone needs about ten seconds to get a large photo ready, so the form says so and Save waits for it.
- Paying opens the phone's UPI app with the amount filled in. Pangat never knows whether it was paid: the friend says so and the host confirms.

## Your events (0.8)

- The owner of any event but a wedding: create it, change its name, date, place, food, functions, questions and reply cut-off, a trip's days, co-owners, what friends see and who has signed in, clear a reply, delete the event. A co-owner gets none of these, as on the website.
- The rules are in `src/lib/eventChanges.ts` and `src/lib/createEvent.ts`, called by the website's actions and the app (`src/lib/appSettings.ts`, `POST /api/app/events`).
- Several things changed on one page are all checked before any is saved. Two people changing the same thing: the app asks, as for a family.
- Creating: the app sends a mark made once per form, so trying again after a lost answer finds the event instead of making a second.
- Deleting counts down 5 seconds with a Stop button. It can't be undone.
- Left out on purpose: a function's icon (the app shows none).

## Name, icon, address

- `mobile/app.config.json`: name, id, web address, version. Nothing else in the app or its Android project repeats them.
- `mobile/src/icon.png`, then `python3 make-icon.py` in `mobile/`.
- `com.pangat.trial` is a stand-in id. Settle it before the first Google Play upload: it can never change after that, and a phone treats another id as another app.
- No Google Play registration or upload until the owner has settled the name (owner, 1 Jan 2027).

## /api/app

- `code`, `verify`, `refresh`, `signout`, `events`, `events/<slug>`, `events/<slug>/change`, `events/<slug>/bill`. Types in `src/lib/appApi.ts`, shared by both ends.
- Signing in is by a token the app keeps (`Authorization: Bearer`), never a cookie. Supabase is asked about it on every request.
- Hosts read as themselves, so row-level security applies. A friend's answer carries only what their pages on the website show: the host's switches and `forFriend` apply, and costs stay out until the host splits them.
- Installed apps can't be changed from here. Add fields; don't rename or remove them. If that can't be avoided, raise `MIN_APP`, and older apps ask for an update.

## Google sign-in

Google refuses to run inside an app's own browser engine, so the app opens the phone's browser and comes back: the steps are in `src/lib/appGoogle.ts`. It uses the website's Google sign-in as it stands, with no Google or Supabase setting of its own. Supabase must keep `https://pangat-tau.vercel.app/**` among its redirect URLs.

- The code that comes back is useless without a secret the app keeps (PKCE), and the link back names our app id as the only receiver.
- `/api/app/back` reads the app id from `mobile/app.config.json`, which is why `.vercelignore` lets that one file through. Changing the id changes both ends; apps with the old id can then no longer sign in with Google.

## Kept on the phone

The sign-in and the last copy of each page, in the app's private storage. Not in Android's backups. Signing out deletes them; an event they are no longer in is deleted at the next update.

## Making the file to install

1. GitHub builds it unsigned: the Android app action, on any pull request that changes `mobile/`, or by hand from the Actions tab. The newest one is also on a draft release, "App, unsigned", which only people who can change the repository see. Never publish that release.
2. Raise `versionCode` (and `versionName`) for every file given out.
3. Sign it with the trial key. **The key is never in the repository.** It is in the Claude project's files (`android/`). Without it, people must uninstall before they can update.

Tests: `npm run build` in `mobile/` (also in CI, as the app breaks if `src/lib` changes under it). The screens run in any browser with `npm run dev`, but the website only answers the app's own address, so a full test serves `dist` at `https://localhost`.
