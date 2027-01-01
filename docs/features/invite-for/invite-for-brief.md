# The whole family, or only the person invited

Owner, 1 Jan 2027: get-togethers and trips ask whether the family is included or only the person invited; the organiser chooses when creating the event, once for the whole event. Design approved the same day: https://claude.ai/artifact/UXBNj1DjSrA2HHDiZpYb8q

## Rules

- "Who is each invitation for?": **The whole family** / **Only the person invited**. Nothing is chosen to start with and the event can't be created without it. Changed later in Event settings → Each invitation is for.
- `events.invite_for` is `family`, `person` or null. Null = made before this: the whole family, and guests are told nothing until the organiser chooses.
- Only the person: every yes is 1, every waiting guest 1 × the pending show rate. No guest count on forms, list, sheet or contacts; counts typed earlier are kept in the database, not shown. The database refuses more than 1 (`responses_one_person`), whatever page or app sent it.
- To only the person, after replies: `change_invite_for` turns a yes for 4 into a yes for 1 and remembers the 4 in `households.said_before`. Mixed food counts as non-veg until they say. The organiser sees who, and the new headcount, before it is done; then a WhatsApp message for each. A guest's own page says it once, until they answer.
- Back to the whole family: replies stay at 1 until they answer again.
- Group link: who it covers is said only after sign-in and a match. Someone waiting answers yes or no.
- Costs: "per person" and "per family" are one choice, **Equally**; paying for two = Exact amounts. Expenses saved before keep their sizes and shares, and still say "Equally per person" with the sizes.
- The standard WhatsApp texts follow the choice; the organiser's own text is never changed, and settings remind them to read it.

## Where

| What | File |
| --- | --- |
| Rules and wording | `src/lib/inviteFor.ts` (tests in `tests/inviteFor.test.ts`) |
| Database | `supabase/migrations/0046_invite_for.sql`, proof in `supabase/tests/0046_invite_for.sql` |
| The choice | `src/app/ui/ForChoice.tsx`; create form; `settings/InviteForSection.tsx` |
| Changing it | `src/lib/eventChanges.ts` (`inviteForPreview`, `changeInviteFor`, `peopleToTell`) |
| Guest page | `GuestFlow.tsx`, `TripReply.tsx`, `tFor` in `src/lib/i18n.ts` |
| Costs | `SharedBook.one`, `Person.was` in `src/lib/sharedExpenses.ts` |

Marathi and Hindi are drafts for a native reader. The app gets its own screens in 0.9; until then 0.8 shows its count boxes and the server counts one.
