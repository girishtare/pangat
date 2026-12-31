# Shared expenses: build brief

Status: draft for the owner, 29 December 2026. Nothing is built.

Several people pay for one event and Pangat works out who owes whom. It is for every event kind except weddings, and it replaces the one-payer Expenses page in `docs/features/event-kinds/event-kinds-brief.md` (stage 5 there). An event with one person paying is the same page with one person in it.

Designs: canvas "Pangat beyond weddings" (private to the owner). Page [Shared expenses](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-split) shows these screens in today's look; page [New look](https://claude.ai/artifact/Ej773pzCaT4bZVMs4cDkaC#page-new-look) proposes a redesign of the whole app. The owner is refining the New look (29 Dec 2026); the rules and sums below hold for either.

## Rules

1. **Weddings don't change.** The bride's and groom's Expenses page, its tables and `save_expense` stay as they are.
2. **One event at a time.** No balances across events.
3. **Pangat never holds or moves money.** It records what people say they paid.
4. **Whole rupees only**, as in settle up on the wedding page.
5. **No sign-up for guests.** Each person has a private link.
6. **The host's page is for the owner only**, as Expenses is today. A co-owner who shares the cost uses their own link.

## Words

- **Person**: someone sharing the cost. Usually a family from the guest list, but not always: the host is not on the list, and a friend may pay without being invited.
- **Family size**: how many people that person pays for.
- **Expense**: what something costs, and each person's share of it.
- **Payment**: money given to a vendor for an expense.
- **Settlement**: money one person gives another to square up.

## Host screens

**1. Who's sharing.** Opens the first time the owner uses Expenses.
- Lists the owner, then families with a Yes. Families that said No are shown unticked; those still to reply are left out until they do.
- Family size starts at the family's reply (the largest function's headcount if there are several) and can be changed. So can the number eating non-veg.
- "Add someone else" takes a name, an optional mobile and a family size. *Not drawn.*
- With only the owner ticked, the page hides splits, balances and settling up.

**2. Add an expense.**
- What, amount, who paid, date, how to split, and who is in it.
- Splits: Equally per person, Equally per family, Non-veg only, Exact amounts, Don't split. Everyone is ticked to start, and every new expense starts at **Equally per person** (owner, 31 Dec; before that, the split used last).
- **Changing who pays what** (owner, 31 Dec; design: https://claude.ai/artifact/RvMHgCJg1dDUqLPRP7L3a5). Each share is a box: type over one and the others share the rest. − / + changes a family's number of people for this expense only, with "Reply says 3" or "Usually 2" beside it. Undo per family, or Undo all changes. Changing the kind of split clears typed shares. It can't be saved while it doesn't add up. A typed share stays when the amount changes later.
- The organiser can change all of any expense, a friend's too. Friends see the numbers and shares but can't type them, and what the organiser set ("Set by Amit") stays when they change their own expense.
- **Non-veg only** shares the cost by how many in each family eat non-veg, taken from their replies. A family with none pays nothing. It is offered only when the event asks about food.
- Exact amounts must add up. Until they do, Save is off and the page says "₹500 still to share out" or "₹500 too much".
- "Paid in full" is the default. "Part paid" takes one or more payments, each with its own payer, and a due date for the rest. *Not drawn.*
- More details: function, category, vendor, notes; then discount, GST and the bill (stage 1B). *Not drawn.*

**3. Who owes whom.**
- What the owner gets back or owes, total spent, own share, own payments.
- Balances: each person's share, paid and balance.
- Payments that settle everything, each with Remind (WhatsApp) and Paid.
- All expenses. Tapping one opens it to edit or delete.

## A person's own link

**4. What I owe.** The amount, who to pay, and their share of each expense they are in, with the working: "₹24,000 ÷ 12 people × your 2". If they are owed: "You get back ₹4,700", with who will pay. If neither: "All square".

**5. Pay.** The receiver's UPI ID with Copy, a button to open a UPI app, then "I've paid by UPI" or "I've paid in cash". With no UPI ID saved it says "Ask Amit for the UPI ID" and shows only the last two.

**6. Paid.** Shows "Waiting for Amit". Amit sees "Suresh marked ₹9,700 as paid. Did it arrive?" with Yes and Not yet.

**7. Add my own.** What, amount, everyone or chosen people, by family size or equally, and a photo of the bill. The payer is always the person whose link it is.

What a person can see: their own balance, the expenses they are in (title, amount, who paid, their own share), and the UPI ID of someone they owe. Not other people's balances, mobiles or links.

Pages follow the person's slip language, with the usual switch. All Marathi needs a native reader before it goes live.

## The sums

All stored as whole paise in `bigint`, always a multiple of 100, using `mulDivRound` and `formatRupees` from `src/lib/expenses.ts`. New code goes in `src/lib/sharedExpenses.ts`, used by browser and server alike.

**Sharing an amount.** Round each share down to the rupee, then give the spare rupees one each to the largest leftover fractions; ties go in list order. An amount typed with paise is refused: "Enter whole rupees."
- ₹1,000 equally between 6: 167, 167, 167, 167, 166, 166.
- ₹4,800 non-veg only, eaters 2, 2, 0, 1, 2, 1: 1,200, 1,200, 0, 600, 1,200, 600.
- ₹14,401 by family size 2, 2, 2, 1, 3, 2: 2,400, 2,400, 2,400, 1,200, 3,601, 2,400.

**Part-paid expenses.** Only money already paid counts towards balances, as on the wedding page. The paid amount is shared in proportion to the stored shares with the same rounding, so once it is fully paid it equals those shares exactly.

**Balance** = payments made + settlements made − settlements received − share of what has been paid. Balances always add up to zero.

**Who pays whom.** Match the person who owes most with the person owed most, for the smaller of the two amounts, and repeat. This needs at most one payment fewer than the number of people. It is short, though not always the shortest possible, so the page must not claim "the fewest payments".

**Settlements waiting for confirmation** don't change balances. They are taken off the list of payments still to make and shown as "waiting", so nobody is asked twice.

**Sample for the tests** (the design's reunion; total ₹55,200):

| Expense | Paid by | Amount | Split |
|---|---|---|---|
| Villa | Amit | 24,000 | Family size |
| Dinner | Farah | 14,400 | Family size |
| Bus | Kavita | 9,000 | Family size |
| Drinks | Rohit | 6,000 | Equally: Amit, Farah, Rohit, Suresh |
| Cake | Neha | 1,800 | Equally |

| Person | Size | Share | Paid | Balance |
|---|---|---|---|---|
| Amit | 2 | 9,700 | 24,000 | +14,300 |
| Farah | 2 | 9,700 | 14,400 | +4,700 |
| Kavita | 2 | 8,200 | 9,000 | +800 |
| Neha | 1 | 4,250 | 1,800 | −2,450 |
| Rohit | 3 | 13,650 | 6,000 | −7,650 |
| Suresh | 2 | 9,700 | 0 | −9,700 |

Payments: Suresh to Amit 9,700; Rohit to Farah 4,700; Rohit to Amit 2,950; Neha to Amit 1,650; Neha to Kavita 800.

## Awkward cases

- **A family size changes.** Expenses already saved keep their shares; new ones use the new size. The size follows the family's reply, unless the owner chose one in Who's sharing (`shared_people.size_own`); the same size is used for a per-person advance.
- **Someone joins late.** They are not added to earlier expenses.
- **Removing a person** is refused while they are in any expense, payment or settlement.
- **Deleting a family** keeps the person and their money, without the guest list connection.
- **An expense changes after people have settled.** Settlements stay and balances are worked out again, so someone may now be owed money.
- **Two people edit at once.** The second save is refused: "Rohit changed this a moment ago. Look again before saving."
- **"Not yet" on a payment** puts it back on the list and tells the payer on their link.
- **Deleting an expense** hides it and keeps it in the history; the owner can bring it back.

## Private links

- A new address, `/s/<code>`, with its own 10-character code made the same way as `households.link_code`. The invitation link is not reused: it is on printed slips and gets forwarded, and it can't be replaced.
- **The link is the key.** Anyone holding it can see that person's balance and add entries as them. The share message says "This link is only for you."
- The owner can replace a link; the old one stops working at once.
- Opening a link never changes anything, because WhatsApp opens links to make previews. Changes happen only on a button press.
- Not indexed, not cached. An unknown code answers 404, like the guest page.
- Every add, edit, delete, settlement and confirmation is written to the history, with who did it and whether by link or by the owner.

## Database (additive, one migration)

| Table | Holds |
|---|---|
| `shared_people` | event, household (optional; emptied if the household is deleted), name, mobile, family size, number eating non-veg, link code (unique), UPI ID, last reminded |
| `shared_expenses` | event, title, amount, split kind, date, due date, function, category, vendor, notes, added by, deleted at, version; discount, GST and bill columns as in 0029 and 0034 |
| `shared_shares` | expense, person, number counted (family size or non-veg eaters), share |
| `shared_payments` | expense, person, amount, date, method |
| `shared_settlements` | event, from, to, amount, date, method, status (waiting, confirmed, not received) |
| `shared_history` | event, what, before and after, by whom, when |

- RLS on every table: read for the owner only, through `private.is_owner(event_id)`. No write grants and no anonymous policies. Personal links are served by server code with the service-role key, looked up by code, as guest pages are.
- `save_shared_expense` (service role only) saves an expense, its shares, its payments and the history row together. It refuses shares that don't add up, payments above the amount, people from another event and an old version number.
- Deleting an event must also delete its bill files: the clean-up in `src/lib/store/admin.ts` reads only `expenses` today.
- Demo mode shows "needs a database", as Expenses does now.

## Stages, one PR each

These come after stage 2 of the event kinds brief, which adds the first non-wedding kinds.

- **1A. Host: the core.** Who's sharing, add and edit expenses (including part paid), balances, payments to make, Paid. The sums and their tests come first.
- **1B. Host: the rest.** Bills, discount and GST, export to Excel.
- **2. Personal links, view only.** What I owe and Pay, UPI IDs, sharing links and reminders by WhatsApp, replacing a link.
- **3. Guests take part.** Add my own, "I've paid", confirming, history with bring back.

After 1A it is usable by a host who enters everything. Try each stage on a throwaway event first.

**Test before stage 2:** the "Open my UPI app" button (`upi://pay` with the receiver's UPI ID, name and amount) from WhatsApp's browser and Chrome on Android, and from an iPhone, with Google Pay, PhonePe and Paytm. No clear rule was found on web links that pay a personal UPI ID; some apps may refuse. If it isn't reliable, drop the button and keep Copy.

## Done when

- The sample gives exactly the figures above, and random tests show shares always equal the amount and balances always add up to zero.
- A co-owner and a signed-out visitor can't read the owner's page or tables, tested in SQL and live.
- One person's link can't show or change anything beyond "What a person can see" and their own entries.
- A wedding's Expenses page shows the same figures before and after the migration.
- No sideways scroll at 360 px on the personal pages.

## What other apps do (home pages read 29 December 2026)

| App | Worth taking | Not for Pangat |
|---|---|---|
| Splitkaro | Closest rival: Indian, groups for trips, homes and clubs | Reading bank SMS and statements, personal budgets |
| Tricount | Three steps, no sign-up to try, plain wording | Payment card |
| Splid | No sign-up, summary as Excel | Offline groups, 150 currencies |
| SplitMyExpenses | Everything filled in when adding, nudges, clear rule for the odd rupee | Bank sync, recurring bills |
| Venmo | Little: it is a US payments app | Moving money |

None of the pages mentions splitting from guest replies (family size, non-veg eaters). That is Pangat's reason to exist here.

## Not included

Balances across events, foreign currencies, scanning bills, recurring costs, collecting money through Pangat, and shared expenses for weddings.

## Choices this brief assumes

Recommended to the owner on 29 December 2026. They stand unless the owner changes them before stage 1A.

1. **Default split:** by family size, not equally per person listed.
2. **Guests' entries:** count straight away, and the owner can undo them. No approval step.
3. **Who sees what:** each person sees only their own balance, not everyone's.
