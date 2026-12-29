# Event kinds: build brief (direction A)

Status: design, 29 Dec 2026. Nothing is built. Screens: https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC, page "A in detail".

Pangat stays one product with one look. The host picks a kind of event; that sets the starting functions, guest groups, questions and pages. Weddings keep working exactly as they do now.

## Rules

1. **Weddings don't change.** Bride's and groom's sides, slips, cards per side, co-owners per side and settle up all stay.
2. **The kind only sets the starting point.** After that the host changes everything in Event settings. The kind itself can't be changed once the event exists.
3. **Other events have groups, not sides.** A group is a label for filtering lists and headcounts. It is not an access rule.
4. **Co-owners of other events see the whole event**, up to 3. The owner alone still has Event settings, Caterer numbers and Expenses.
5. **"Household" stays the word** on host pages. One household still gets one link.

## What each kind starts with

| Kind | Functions | Groups | Children asked | Arrival asked | Replies close | Slips |
|---|---|---|---|---|---|---|
| Wedding | Haldi, Wedding, Reception | Bride's side, Groom's side (fixed) | No | Yes | 15 days before | On |
| Birthday | Party 05:00 pm | Family, Friends, School | Yes | No | 3 days before | Off |
| Housewarming | Puja 09:00 am, Lunch 12:30 pm | Family, Friends, Neighbours | No | Yes | 4 days before | Off |
| Naming ceremony | Ceremony 11:00 am, Lunch 12:30 pm | Mother's family, Father's family, Friends | No | No | 5 days before | On |
| Puja | Puja 10:00 am, Prasad 12:30 pm (veg only) | Family, Friends, Neighbours | No | No | 3 days before | Off |
| Get-together | Dinner 07:30 pm | None | No | No | 5 days before | Off |
| Office event | Dinner 07:30 pm | None | No | No | 4 days before | Off |
| Something else | Event 06:00 pm | None | No | No | 5 days before | Off |

Cut-offs are 11:59 pm on that day. They are first guesses.

## Screens

**Create an event.** The kind comes first. The date label, name example and "What you start with" panel follow it. If the default cut-off is already past, use the day before the event and say so.

**Dashboard.** With one function, a large headcount on the left and the households still waiting on the right, each with Remind. With two or more, today's function cards. The filter shows groups; hide it when there are none.

**Guest list.** Group replaces Side, as a column and as a filter with counts. The Slips column shows only when slips are on. Phones keep today's stacked cards; the canvas shows the table scrolling only because it is a drawing.

**Add one household.** Group pills replace Side. "New group" adds one in place, for the owner only. "Invited to" shows only with two or more functions. "Send the invitation by" shows only when slips are on; otherwise it is WhatsApp, or by hand when there is no mobile.

**Event settings, Guests tab (new).** Groups (English, Marathi, household count), questions, and pages in use. A group with households can't be removed until they are moved; the message says how many. Turning a page off hides it and deletes nothing. On a wedding this tab has questions and pages only.

**Guest reply.** With one function, invitation and reply share one screen, and "This isn't for us" opens today's mobile lookup. With two or more, today's two steps stay. Children is asked under people, starts at 0 and can't exceed people. Veg stays as it is: non-veg starts at 0.

**Expenses.** Built as shared expenses (`docs/features/shared-expenses/shared-expenses-brief.md`). With only the owner paying, there is no "Who pays", no "Paid by" and no Settle up. Shows left to pay, total, paid, and cost per expected guest (total divided by the largest function's expected count).

**Invitation card.** One card per event in English and Marathi, not one per side.

## Wording to check

Guest texts that say "the family" don't suit an office event; use "the host" there. New Marathi, needs a native reader:

| English | Marathi draft |
|---|---|
| How many children? | त्यापैकी लहान मुले किती? |
| This isn't for us | हे आमच्यासाठी नाही |
| Please call the host | कृपया यजमानांशी संपर्क साधा |

The WhatsApp invitation and reminder texts already suit any event.

## Database

All changes add to what is there; no wedding row is rewritten.

- `events.kind`: allow the seven new kinds. Add `ask_children`, `ask_arrival`, `use_slips`, `use_numbers`, `use_expenses`, with defaults that match a wedding today.
- `event_groups`: event, name in English and Marathi, order. At most 6 per event. Hosts of the event can read; only the server writes.
- `households.group_id`, optional; must belong to the same event. `households.side` becomes optional: required on a wedding, empty otherwise, enforced by a trigger.
- `responses.children` and `response_history.children`, default 0, never more than heads. The history trigger must copy it.
- `create_event` takes the kind, groups and switches. `import_households` takes a group.
- Expenses: new tables, listed in the shared expenses brief. The wedding's tables and `save_expense` are not touched.
- Cards: `card_event_en_path` and `card_event_mr_path`.

**Access rules need no change.** `can_see_side` and `can_see_household` already let a co-owner with no side see every household, including one whose side is empty. The co-owner limit trigger also already stops at 3. Prove both in SQL with throwaway users before merging.

## Stages, one PR each

1. **Groundwork.** Migration for kinds, groups and switches; every page reads "side or group" from one helper (`src/lib/sides.ts`). Nothing visible changes. Check: a wedding looks and behaves as before.
2. **First three kinds.** Birthday, Housewarming and Get-together: Create, Dashboard, Guest list, Add, import and export, guest reply. Expenses, To-do and slips are hidden for these until their stage.
3. **Children.** The question, the headcounts and the export.
4. **Guests tab** in Event settings, plus To-do and slips for the new kinds.
5. **One card per event.** Expenses have their own stages in the shared expenses brief and can start any time after stage 2.
6. **The other four kinds**, with the office wording.

People can start using it after stage 2.

## Not in this

Party mode (direction C: one open link), looks per occasion (direction B), Jain as a third food choice, co-owners limited to a group.

## Owner to decide

1. Birthday asks for children, though the wedding form dropped the adults and children split. Drawn as yes.
2. Co-owners of a party see everyone. Drawn as yes; limiting them to a group means new access rules.
3. Start stage 1 after the 3 January review, so the wedding's figures are recorded before the database changes.
