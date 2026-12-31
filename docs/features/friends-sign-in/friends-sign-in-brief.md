# Friends' sign-in: how it works

Approved by the owner, 31 December 2026. Design: https://claude.ai/artifact/Hrr96FMmN8pYBxd7diHFnK. Get-togethers and trips only.

## Rules

1. **Replying never needs a sign-in.** The family's link (`/r/<token>`) works as before; a card on it leads to signing in.
2. **Sign in with Google or a code by email (Supabase decides how long: 6 to 10 digits).** No password. Phone sign-in comes later (it needs an SMS provider). Sending again stays on the code screen, also after a new release or a reload: `sendCode` must never set a cookie (`codeClient("send")`), and the tab remembers the email for an hour.
3. **The first sign-in comes from the family's own link** (`/join/<token>`), which ties the login to that family. After that `/sign-in` or `/host` is enough. The first person of a family joins at once; anyone later waits for a yes from someone already in, or from the owner. Two people per family; one family per event. Someone removed or turned down needs a yes to come back.
4. **Three pages**: Event (`/e/<slug>`), Who's coming (`/guests`) and Costs (`/costs`).
5. **Other families' phone numbers and emails never reach a guest's browser.** `forFriend` (`src/lib/friends.ts`) trims the costs; a UPI ID goes only to someone who owes that person.
6. **A friend adds what their own family paid.** Whose it is comes from who is signed in, never from the browser. It counts at once. They change or remove only their own, and no longer once the host has changed how it was paid, or split it in a way friends can't choose. A share or a number of people the host set stays as the host set it. The host can change or remove anything.
7. **"I've paid" is a claim** (`shared_claims`). Nothing moves until the person owed, or the host, says it arrived.
8. **Every change to the costs is listed** (`shared_changes`), for friends and host alike.
9. **The owner can switch off** signing in, Who's coming, Costs, or adding, in Event settings. Who's coming off also hides the counts per day. The switches start on.

## Where it lives

`src/app/friends` (sign-in and join boxes, actions, page frame), `src/app/join`, `src/app/sign-in`, `src/app/e`; `src/lib/friends.ts` (rules, tested in `tests/friends.test.ts`), `src/lib/guest.ts` (who is asking), `src/lib/store/friends.ts`. Migration 0042; proof in `supabase/tests/0042_friends_sign_in.sql`.

Emails and limits: `docs/auth-setup.md`, "Friends' codes", and `supabase/templates/README.md`.

## Not built

Phone sign-in, offline use, comments, Marathi or Hindi on the signed-in pages, a sign-in for someone who shares the costs but wasn't invited.
