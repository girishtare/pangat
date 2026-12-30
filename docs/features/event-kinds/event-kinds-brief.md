# Event kinds: build brief

Status: design, 29 Dec 2026; stage 1 (groundwork) done 30 Dec. Screens (private to the owner): [Stage 2](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-st2), every screen to build next; [Create an event](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-dc) for all eight kinds, and the whole app in the [New look](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-new-look), which the owner is refining. Page "A in detail" is the earlier version in today's look.

Pangat stays one product with one look. The host picks a kind of event; that sets the starting functions, guest groups, questions and pages. Weddings keep working exactly as they do now.

## Rules

1. **Weddings don't change.** Bride's and groom's sides, slips, cards per side, co-owners per side and settle up all stay.
2. **The kind only sets the starting point.** After that the host changes everything in Event settings. The kind itself can't be changed once the event exists.
3. **Other events have groups, not sides.** A group is a label for filtering lists and headcounts. It is not an access rule.
4. **Co-owners of other events see the whole event**, up to 3. The owner alone still has Event settings, Caterer numbers and Expenses.
5. **The word is "family", not "household"** (owner, 30 Dec 2026), everywhere people read it: host pages, buttons, messages, Excel. An office event says "guest". One family still gets one link. Code and database names (`households`, `household_id`) stay as they are.
6. **Nothing the app does today is removed** (owner, 29 Dec 2026). A new look or a new kind may move or rename something, never drop it. The checklist is at the end of this brief.
7. **Standard type sizes** (owner, 29 Dec 2026): about 14 to 15 px text and 24 to 28 px titles on laptops, 15 to 16 px text and 22 to 24 px titles on phones. The guest reply page stays slightly larger.

## What each kind starts with

| Kind | Functions | Groups | Children asked | Arrival asked | Replies close | Slips |
|---|---|---|---|---|---|---|
| Wedding | Haldi, Wedding, Reception | Bride's side, Groom's side (fixed) | No | Yes | 15 days before | On |
| Birthday | Party 05:00 pm | Family, Friends, School | Yes | No | 3 days before | Off |
| Housewarming | Puja 09:00 am, Lunch 12:30 pm (veg only) | Family, Friends, Neighbours | No | Yes | 4 days before | Off |
| Naming ceremony | Ceremony 11:00 am, Lunch 12:30 pm (veg only) | Mother's family, Father's family, Friends | No | No | 5 days before | On |
| Puja | Puja 10:00 am, Prasad 12:30 pm (veg only) | Family, Friends, Neighbours | No | No | 3 days before | Off |
| Get-together | Dinner 07:30 pm | None | No | No | 5 days before | Off |
| Office event | Dinner 07:30 pm | Teams, typed by the host | No | No | 4 days before | Off |
| Something else | Event 06:00 pm | None | No | No | 5 days before | Off |

Cut-offs are 11:59 pm on that day. They are first guesses. The ceremonies themselves (Puja, Ceremony) start as "No food".

## What the create form asks, by kind

The kind is the first question. Choosing another kind changes the fields below it.

| Kind | Asks | Name it suggests | Also offered, unticked | Who pays starts at |
|---|---|---|---|---|
| Wedding | Bride's name, Groom's name | Priya & Rohan's wedding | Mehendi, Sangeet | The two sides share |
| Birthday | Name, Turning, Where | Aarav turns 5 | Cake cutting | I'm paying |
| Housewarming | Family name, New address, Map link | The Kulkarni family's new home | | I'm paying |
| Naming ceremony | Mother's name, Father's name, Baby's name (optional) | Neha & Amit's baby's naming ceremony | | I'm paying |
| Puja | Which puja, Host family, Where | Satyanarayan puja at the Joshi home | Aarti | I'm paying |
| Get-together | What for, Where | What was typed | Drinks | We split the cost |
| Office event | Company or team, Occasion, Who guests can call | Sahyadri Tech annual dinner | Talks | The company pays |
| Something else | Event, Where | What was typed | | I'm paying |

Every kind then asks the same things: the name in English and Marathi (with Suggest Marathi), the date, when replies close, the functions (time and food for each, or add another), groups, who pays, and the three switches (children, arrival, printed slips).

- The suggested name follows the fields until the host types their own.
- "Where" fills the venue of every function; "Map link" fills their map link. "Who guests can call" is the event's contact.
- Required: the name fields used in the suggested name, a date still to come, and at least one function. Replies can't close after the event.

## Screens

**Create an event.** The kind comes first. The date label, name example and "What you start with" panel follow it. If the default cut-off is already past, use the day before the event, or the day itself for an event today, and say so.

**Dashboard.** With one function, a large headcount on the left and the families still waiting on the right, each with Remind. With two or more, today's function cards. The filter shows groups; hide it when there are none.

**Guest list.** Group replaces Side, as a column and as a filter with counts. The Slips column shows only when slips are on. Phones keep today's stacked cards; the canvas shows the table scrolling only because it is a drawing.

**Add a family.** Group pills replace Side. "New group" adds one in place, for the owner only. "Invited to" shows only with two or more functions. "Send the invitation by" shows only when slips are on; otherwise it is WhatsApp, or by hand when there is no mobile.

**Event settings, Guests tab (new).** Groups (English, Marathi, family count), questions, and pages in use. A group with families can't be removed until they are moved; the message says how many. Turning a page off hides it and deletes nothing. On a wedding this tab has questions and pages only.

**Guest reply.** With one function, invitation and reply share one screen, and "This isn't for us" opens today's mobile lookup. With two or more, today's two steps stay. Children is asked under people, starts at 0 and can't exceed people. Veg stays as it is: non-veg starts at 0.

**Expenses.** Built as shared expenses (`docs/features/shared-expenses/shared-expenses-brief.md`). With only the owner paying, there is no "Who pays", no "Paid by" and no Settle up. Shows left to pay, total, paid, and cost per expected guest (total divided by the largest function's expected count).

**Invitation card.** One card per event in English and Marathi, not one per side.

## Wording to check

Guest texts that say "the family" don't suit an office event; use "the host" there. New Marathi, needs a native reader:

| English | Marathi draft |
|---|---|
| How many children? | त्यापैकी लहान मुले किती? |
| This isn't for us | हे आमच्यासाठी नाही |
| How many of you are coming? | किती जण येणार? |
| Yes, 4 of us are coming | हो, आम्ही 4 जण येणार |
| Sorry, we can't come | येऊ शकणार नाही |
| to see the details (WhatsApp invitation) | कार्यक्रमाची माहिती पाहण्यासाठी |
| Please call the host | कृपया यजमानांशी संपर्क साधा |

The WhatsApp reminder already suits any event. The invitation says "see the invitation card"; an event with no card says "see the details".

## Database

All changes add to what is there; no wedding row is rewritten.

- `events.kind`: allow the seven new kinds. Add `ask_children`, `ask_arrival`, `use_slips`, `use_numbers`, `use_expenses`, with defaults that match a wedding today.
- `event_groups`: event, name in English and Marathi, order. At most 6 per event. Hosts of the event can read; only the server writes.
- `households.group_id`, optional; must belong to the same event. `households.side` becomes optional: required on a wedding, empty otherwise, enforced by a trigger.
- `responses.children` and `response_history.children`, default 0, never more than heads. The history trigger must copy it.
- `create_event` takes the kind, groups and switches. `import_households` takes a group.
- Expenses: new tables, listed in the shared expenses brief. The wedding's tables and `save_expense` are not touched.
- Cards: `card_event_en_path` and `card_event_mr_path`.

**Access rules need no change.** `can_see_side` and `can_see_household` already let a co-owner with no side see every family, including one whose side is empty. The co-owner limit trigger also already stops at 3. Prove both in SQL with throwaway users before merging.

## Stages, one PR each

1. **Groundwork.** Migration for kinds, groups and switches; every page reads "side or group" from one helper (`src/lib/sides.ts`). Nothing visible changes. Check: a wedding looks and behaves as before.
2. **First three kinds.** Birthday, Housewarming and Get-together: Create, Dashboard, Guest list, Add, import and export, guest reply. Expenses, To-do and slips are hidden for these until their stage.
3. **Children.** The question, the headcounts and the export.
4. **Guests tab** in Event settings, plus To-do and slips for the new kinds.
5. **One card per event.** Expenses have their own stages in the shared expenses brief and can start any time after stage 2.
6. **The other four kinds**, with the office wording.

People can start using it after stage 2.

## Stage 2 in detail

Screens: [Stage 2](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-st2). Birthday, Housewarming and Get-together only.

**What shows.** Home, Guests (List and Invitations) and Settings. Expenses, To-do, Slips, Caterer numbers and invitation cards stay hidden for these kinds; new events start with those switches off.

**Create.** Wedding, Birthday, Housewarming and Get-together can be chosen, with one line saying the others come later. No "Who pays", children or slips switches yet. Groups can be added and removed (6 at most, no two alike); choosing another kind resets them. The arrival switch follows the kind. An error lists every missing field and a past date together.

**Home.** One function: one headcount. Two or more: a row each, and the title uses the function with food. The group filter changes the headcount, the waiting list and every number. A family with no guest count counts as the usual family size.

**Guest list.** One function shows a single "Coming" column; two or more show a column each. No Group column or filter when there are no groups. "WhatsApp sent" replaces Invitation mode, and says "By hand" with no mobile. A get-together says "Add a guest" and "Family or person".

**Excel.** The Group column shows only when there are groups, and function columns only with two or more. No "Send the invitation by". An unknown group in an import can be added from the check step (owner only).

**Settings.** Event details with one contact, functions, the arrival question, show-up percentages, co-owners (one list of 3), clear a reply, delete event. The kind is shown but can't be changed. Renaming and removing groups waits for stage 4.

**Guest reply.** One function: one screen with the headcount, non-veg, "Yes, 4 of us are coming" and "Sorry, we can't come". Two or more: today's two steps, and every function needs an answer. After replies close: their reply, and a button to call the host.

**Database.** `create_event` must also take veg only and a map link for each function.

**Check before merging.** A wedding looks and behaves as before; each new kind goes from Create to a guest's reply on a laptop and a phone; a co-owner of a party sees every family but not Settings.

## Not in this

Party mode (direction C: one open link), looks per occasion (direction B), Jain as a third food choice, co-owners limited to a group.

## Owner to decide

1. Birthday asks for children, though the wedding form dropped the adults and children split. Drawn as yes.
2. Co-owners of a party see everyone. Drawn as yes; limiting them to a group means new access rules.
3. Stage 2 in the New look or today's look. Suggested: the New look, for weddings too, after the 3 January review.

## Checklist: what must still be there

Tick each one off on the new screens before a page replaces today's.

- **Home:** both sides or one side; cards invited, yes, no, waiting, replied; people invited (and cards with no guest count), confirmed, veg, non-veg, expected; how expected is worked out.
- **Guest list:** the summary cards; add, import, export; every column and its sort; search by name, mobile, code, place or notes; 50 a page; card and WhatsApp sent ticks; print slip tick; Download patrika; the "not us" queue.
- **Family page and form:** name and place in both languages with Suggest Marathi and Undo; country code; language; invited by; functions; guest count; notes; reply on their behalf with arrival; clear warnings on delete.
- **Slips:** print list, language of each slip (one or many at once), print slips with filters and sheet pager.
- **WhatsApp:** invitation and reminder; to do and all; ticks and the send walk-through; Send again; Add to WA invitation; Share card with their name; editable text with the card links; time spent chasing.
- **To-do:** tasks with note, function, deadline, status and overdue; search and filters; people helping; send on WhatsApp.
- **Expenses:** summary and all expenses; due in 14 days; filters, sort and search; vendor and phone; discount in rupees or per cent; GST extra or included; split by percentage or amount; payments added, edited and removed; bills; settlements; export.
- **Caterer numbers:** family's guess, now, frozen, first and revised count, to the caterer, counts on the day, the verdict and the non-veg check.
- **Settings:** a contact for each side; functions with icon, venue, map link and food; show-up percentages; caterer dates; cards, name placement, places in Marathi; made cards (make, delete all, folder, ZIP); co-owners with last sign-in, visits and Send again; delete event.
- **Admin:** clear a reply, owner only.
