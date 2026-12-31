# One link for a group, and guests' emails

Design: https://claude.ai/artifact/YGi9s3yZJrroMyYBVCP3BC (approved by the owner, 31 Dec). Builds on friends' sign-in. Get-togethers and trips only.

## Rules

- One link per event, `/g/<code>`, to post in a WhatsApp group. Signed out it shows the event's name and date, nothing else. Everyone signs in or signs up (Google, or six digits by email).
- The email is saved on one family with room (two people at most): straight in, then "Are you coming?".
- No match: they give their name (Google gives it), the owner is told, and they can reply while waiting. That reply is kept apart and counts only once they are in. A family's own reply is never overwritten by it.
- Saved emails also work without the group link: signing in anywhere lets a person in to every get-together or trip their email is saved for (also with the link closed), and adding a guest with the email of someone who is waiting lets them in.
- The owner says who they are: a family, a new guest, or not invited. Someone turned down stays turned down if they try again with the same email.
- A guess is "likely" only on a full name, or a first name nobody else on the list has and no other surname. "Confirm the N likely ones" takes only those.
- Joining by any route saves the email on the family and on the owner's contact. Remove takes it off the family, or they would walk straight back in.
- Replace: the old link stops at once. Close: nobody new. It closes by itself the day after the last function. People who are in are never affected.
- At most 60 codes an hour from one link.

## Where it lives

| What | Where |
| --- | --- |
| Guest page | `src/app/g/[code]/page.tsx`, `src/app/friends/GroupBoxes.tsx`, `groupActions.ts` |
| Owner's page | `src/app/host/e/[slug]/whatsapp/GroupLink.tsx`, `groupData.ts`, `groupActions.ts` |
| Guests' details (mobile, location, emails; owner, 31 Dec) | `src/app/host/e/[slug]/whatsapp/emails/`, checks in `src/lib/guestDetails.ts` |
| Rules | `src/lib/group.ts`, `src/lib/emails.ts` (tests in `tests/group.test.ts`) |
| Database access | `src/lib/store/group.ts`; migration 0043 |
| Emails held back | `src/app/api/notices/route.ts` |

## Not built

Phone sign-in, messages in the second language, an email to someone who is turned down.
