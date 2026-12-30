# Pangat: wedding features, screen by screen

Everything Pangat does today for a wedding, the only kind of event that can be created. Checked against the code on 30 December 2026. Written so it can be given to a design tool such as Google Stitch.

**Using it with Stitch**

1. Paste **Part 1 (Design brief)** first. It holds the product, the users, the look and the shared pieces.
2. Then paste **one screen from Part 2 at a time**, saying "phone" or "laptop". Asking for every screen at once gives thinner designs.
3. Use **Part 3** to check nothing was dropped.

**One word differs from the live app.** The live app says "household"; the owner decided on 30 December 2026 that people should read "family" everywhere. This document says "family". All names and numbers here are made up.

---

# Part 1. Design brief

## 1.1 The product

Pangat tells the people hosting an Indian wedding how many guests are really coming. Every invited family gets its own reply link, sent on WhatsApp or printed as a QR code on a slip inside the invitation card. They say who is coming to each function (Haldi, Wedding, Reception), how many people, and how many eat non-veg, in Marathi or English. The hosts see a live headcount per function and give the caterer a number they can stand behind.

It is a website, not an installed app. A *pangat* is the traditional row of guests seated together for a wedding meal.

## 1.2 Who uses it

| Person | Device | Needs |
|---|---|---|
| **Guest family**, many over 65 | Phone, inside WhatsApp's browser or from a QR code | Reply in a minute, no sign-in, big buttons, Marathi |
| **Owner**, who created the event | Laptop and phone | Everything: set up, guest list, sending, numbers, expenses |
| **Co-owner**, up to 3 per side | Mostly phone | Their side's guests: add, send, record phone replies |
| **Helper** | WhatsApp only, never signs in | Receives a task as a message |

## 1.3 Words

- **Family:** one invited family = one card = one link = one QR code = one six-character code.
- **Function:** one part of the wedding, such as Haldi, Wedding or Reception.
- **Side:** bride's side or groom's side.
- **Guest Count:** the most people a card is meant to cover (optional).
- **Expected:** Pangat's estimate of how many will come.

## 1.4 Look today

Keep this block to stay close to today's look. Leave it out if Stitch should propose a new one.

- **Mood:** warm, festive, trustworthy, uncluttered. An Indian wedding, not office software.
- **Colours:** maroon `#790d16` (main buttons, headings), dark maroon `#5c0a11`, cream page `#f5efe1`, card `#fffcf5`, sand `#e5d3af` (borders, panels), soft sand `#f2e8d2`, dusty blue `#aec4d4` (fills only, never text), blue for text `#4f6b80`, soft blue `#dfe8ef` (information boxes), ink `#2e1a1c`, soft ink `#5e4446`, green `#1d6b3f` (done), WhatsApp green `#128c4a`. No yellow, except the dot in the logo.
- **Fonts:** Space Grotesk for headings, IBM Plex Sans for text, Noto Sans Devanagari for Marathi.
- **Sizes:** host pages 14 to 15 px text and 24 to 28 px titles on laptops, 15 to 16 px text and 22 to 24 px titles on phones. Guest pages 17 px text.
- **Shapes:** rounded cards (about 20 px), rounded buttons (about 12 px), thin sand borders, few shadows.

## 1.5 Rules for every screen

- Tap targets at least 44 px; guest buttons 54 to 60 px. High contrast. Never colour alone: add a word or an icon.
- Marathi runs longer than English. Long names wrap; they are never cut.
- No sideways scrolling at 360 px. On phones, long tables become stacked cards.
- Times read "10:00 am". Digits are 0-9 in both languages. Money reads ₹1,20,000.
- Host screens are in English. Guest screens are in Marathi and English.
- Host pages can be up to 1,536 px wide.

## 1.6 Shared pieces

- **Laptop frame:** a left rail with the logo; the tabs Dashboard, Guest list, Slips, WhatsApp, To-do, Caterer numbers, Expenses, Event settings, Admin; then All events; and at the bottom the email, role and Sign out. A strip above each page shows the event name in English and Marathi, the date and the person's role.
- **Phone frame:** a top bar with Menu (opens the same tabs), the event name, the current page and the date.
- **Co-owners** don't see Caterer numbers, Expenses, Event settings or Admin.
- **Side badge:** Bride's side, Groom's side or Both sides.
- **Reply badge:** Replied, Partly (some functions still unanswered) or No reply.
- **Phone number box:** a country-code menu (India +91 first) beside the number.
- **Suggest Marathi:** a button that fills the Marathi box from the English one, with Undo. Nothing is saved until the host saves.
- **Pop-ups** for adding, editing and filters. **Confirmation** before anything is deleted.
- **Messages:** success, error, warning and information. Buttons show progress ("Saving…").
- **Search** filters as you type. **Lists** show 50 at a time with Previous and Next.

---

# Part 2. Screens

## A. Public and account pages

### A1. Home page
- Header: logo, How it works, For families, Log in, Sign up free.
- Hero: "Know who is really coming.", a short explanation, **Create a free account** and **Log in**, "Free · Nothing to install · Guests never sign up". Beside it, a phone showing the guest page and a small card with an expected count (684).
- The problem: "400 cards go out. 700 to 800 people are expected. Nobody knows the real number until the day."
- How it works, three steps: send each family its own link; they reply in a minute; you see the real number.
- Two panels: "Made for the eldest guest" and "Both sides, working together", four ticked points each.
- Closing call: "Start with your guest list.", with the two buttons again. Footer with the meaning of the name.

### A2. Sign in
- "Welcome back". **Continue with Google**, "or with email", email, password, "Forgot your password?", **Sign in**. Below: "New to Pangat? Create a free account".
- Errors: wrong email or password; email not confirmed yet; link expired or already used; Google sign-in failed; not working right now.

### A3. Create account
- **Continue with Google**, or email, password (at least 10 characters) and the password again. **Create account**.
- Then: "Almost done. We've emailed a link to …". Note: sign-up with a mobile number is coming later.

### A4. Forgotten password
- Email, **Email me a link**. Then: "If that email has a Pangat account, a link … is on its way." It never says whether the account exists.

### A5. Choose a password
- Reached from an invitation or reset email. Shows the email and, for a new co-owner, the event and side. New password twice, **Save and continue**.

### A6. Your events
- One card per event: small drawing, name, first function's date, role (Owner, or Co-owner and side), **Open event**. Three cards a row on laptops, one on phones.
- **Create an event**. Header with email and Sign out.
- Empty: "No events yet", with the create button.
- Someone with a single event goes straight into it.

### A7. Create an event
- Kind of event: Wedding (the only choice).
- Event name in English and in Marathi (with Suggest), wedding date, replies close on (optional; standard is 15 days before, 11:59 pm).
- "It starts with three functions": Haldi (the day before, 10:00 am), Wedding (11:30 am) and Reception (07:00 pm), with real dates once a wedding date is chosen.
- **Create event** opens Event settings. A person can own up to 10 events.

### A8. No access
- "You are signed in as …, but you are not a host of this event." **All events**, **Sign out**.

## B. Guest pages (phone first, Marathi and English)

### B1. Is this you?
- Must fit one phone screen inside WhatsApp (about 360 × 575 px).
- Logo; a button showing the other language.
- A framed panel like an invitation: "You are invited", the event name, the dates, and the card buttons.
- **Card buttons:** one ("View the invitation card"), or two side by side for a family that gets both languages ("Marathi card", "English card"). Left out when no card is uploaded.
- The family's name in its own box. "Is this invitation for you?" **Yes, that's us** / **No, this isn't us**.
- Small line: "It takes a minute · No sign-up needed".

| English | Marathi |
|---|---|
| You are invited | आपणांस सस्नेह निमंत्रण |
| Is this invitation for you? | हे निमंत्रण आपल्यासाठी आहे का? |
| Yes, that's us | हो, आम्हीच |
| No, this isn't us | नाही, हे आमचे नाही |

### B2. Invitation card viewer
- Full screen over the page. The card's pages as pictures, with the family's own name on the envelope page. **Close**, **Save**, **Share** (Share only where the phone supports it). The phone's Back button closes it.
- If a card isn't ready, the button shows a spinner while it is made, then opens it and offers Open, Save and Share.
- If that fails too, a fallback page "Your invitation card" has Open, Save, Share and Back to your reply, or the card without the name.

### B3. Reply form
- Top: event name, family name, language button. Intro: "Help us host you well. Tell us who's coming."
- One card for each function this family is invited to: name, day, time, venue, Map link.
- **Coming** / **Can't come**: two large buttons, neither chosen at first.
- When Coming:
  - **How many people?** minus and plus, 1 to 30, starting at 2.
  - **How many non-vegetarian?** minus and plus, starting at 0, with "Vegetarian: N" under it.
  - Veg-only functions show "Vegetarian food only." instead. Functions without food show neither.
  - **When will you arrive?** Early / On time / A little late, starting at On time.
- **Send our reply**, then "You can change this until 13 December".
- Error: "Please answer for every function."

| English | Marathi |
|---|---|
| Coming / Can't come | येणार / येऊ शकणार नाही |
| How many people? | किती जण येणार? |
| How many non-vegetarian? | त्यापैकी मांसाहारी किती? |
| When will you arrive? | आपण केव्हा पोहोचाल? |
| Early / On time / A little late | लवकर / वेळेवर / थोडे उशिरा |
| Send our reply | उत्तर पाठवा |

### B4. Thank you
- A tick and "Thank you! We look forward to seeing you.", or "Thank you for letting us know. You'll be missed."
- "Your reply": each function with "Coming · 4 people" and "1 non-veg, 3 veg", or "Can't come"; date, venue, Map.
- Card buttons. "You can change this until …" and **Change our reply**, which reopens the form filled in.
- A family that already replied lands here. If a function was added later, it lands on the form instead.

### B5. Replies closed
- After the cut-off: their reply, with no way to change it, and "Replies are now closed. For any change, please call the family on 98765 43210." The number can be tapped.

### B6. This isn't us
- "Sorry about that. Enter your mobile number and the family will send you your own link." Country code, mobile, **Send**, **Back**.
- Then: "Thank you. The family will check and send you your own link on WhatsApp." It never says whether the number was found.

### B7. Link not valid
- Marathi and English on one page: "This link isn't valid. Please check the invitation or call the family."

## C. Dashboard

- Switch: **Both sides / Bride's side / Groom's side**. A one-side co-owner sees only theirs, with no switch.
- Blue notice when guests opened a wrong link: "2 people opened a link that wasn't theirs and are waiting for their own." **Send their links**.
- **One card per function:** name, date and time; **Expected** and **Confirmed** as large numbers; veg and non-veg under Confirmed (or "veg only", "no food served"); a bar of yes, no and not replied yet; counts for yes, no, waiting and % replied; people invited.
- **All the numbers** (laptop table), a row per function. Cards: invited, yes, no, waiting, replied. People: invited (plus how many cards have no Guest Count), confirmed, veg, non-veg, **Expected** highlighted.
- **How "Expected" is worked out:** confirmed people × 90% + people on unanswered cards × 40%, with each function's sum written out. An unanswered card counts its Guest Count, or the function's average people per "yes" (2 until the first yes). The owner can change both percentages.
- Empty: no functions yet; no guests on the list yet.

## D. Guest list

### D1. The list
- Buttons: **+ Add a family**, **Import from Excel**, **Export to Excel**.
- **Summary cards:** families (with each side's count); how many have no mobile; no Marathi name; invitations not sent (card and WhatsApp, x of y; tap to filter); over their Guest Count (tap to sort). When nothing is missing, a card shows a tick, such as "All 180 have a mobile".
- **Search** by name, mobile, code, place or notes. A key shows which icon stands for which function.
- **Laptop table**, sortable by every column except Print slips:
  - Family: English and Marathi name, note, small Download patrika icon.
  - Guest Count: with a flag such as "6 replied" when more people replied than the card covers. It never stops a guest.
  - Side, Mobile, Location (English and Marathi), Code.
  - Invited to: function icons.
  - Replied: badge.
  - Invitation mode: a card icon, a WhatsApp icon or both, each with a "sent" tick that turns green.
  - Print slips: tick to put it on the print list. A dash for WhatsApp-only families.
- **Phone:** a card per family with the same details and ticks, plus a Sort by menu.
- A name opens the family page in a new tab; saving there refreshes this list.
- Empty: no families yet; nothing matches the search.

### D2. Wrong-link requests (top of the list, only when waiting)
- "Someone opened the link for Shri. A. Joshi & family and said it isn't them. Their mobile: 98765 43210."
- What Pangat found: the family that mobile belongs to; the same family; a family on the other side (not named to a one-side co-owner); or nobody.
- **Send their link on WhatsApp** (when a family was found) and **Dismiss**.

### D3. Add a family (wide pop-up)
- Name: in English (required), in Marathi. Location: in English (suggests known places), in Marathi. One **Suggest Marathi** for both.
- Side (a one-side co-owner's is fixed). Mobile with country code.
- Language: मराठी / English / Both. Used for the slip, WhatsApp message and reply page.
- Send the invitation by: Card, WhatsApp or both. WhatsApp needs a mobile: "Enter phone number to enable the checkbox."
- Invited to: a tick per function. Guest Count (1 to 30, optional). Comments / Notes (optional).
- Always in view at the bottom: a status line, **Save family and add new**, **Save family and close**. After saving: "Added … · code K7M2PQ".

### D4. Import from Excel (pop-up)
1. **Download the template.** It has a column for each of this event's functions, and drop-downs.
2. **Fill it in** with Excel or Google Sheets, one row per family.
3. **Choose the file** (.xlsx or .csv), or paste cells.
- Pangat checks every row first: "112 new · 6 already on the list · 2 problems", with row numbers and reasons.
- The button reads "Add 112 families", or "Fix 2 rows to add families" while any row has a problem. Up to 1,000 rows at a time.

### D5. Family page
- **Save and back to Guest list** link. Header: both names, side, mobile, location, code. Buttons: **Copy guest link**, **Download patrika**, **Print this slip**.
- **Reply:** how and when they last replied (QR code, their link, or a host on their behalf). For each function: Coming / Can't come, People, Non-veg, Arrival. **Save reply on their behalf**. Works after the cut-off too, with a note saying guests can no longer reply.
- **Details and invitations:** the same fields as Add a family. Functions they have replied to stay ticked and locked. **Save details**.
- **Delete family:** only before they reply. Warns that their link, QR code and short code stop working for good.
- Download patrika saves the Marathi and English cards with their name, into a chosen folder on Chrome or Edge on a computer.

## E. Slips

Tabs: **Print list** (with a count) · **Language** · **Print slips**.

### E1. Print list
- "14 slips on the print list · 2 A4 sheets". Table: family, location, side, language, invitation sent or not, Take off. **Clear the list**, **Print these 14 slips**.
- Empty: tick families in the Guest list's Print slips column.

### E2. Language
- Search; menus for side, location and language, with counts.
- Table: tick box, family, location, side, language (English / मराठी / Both, saved as you tap), Print tick.
- Change several at once: "8 ticked: set them to …".

### E3. Print slips
- **Left:** search by name, place or code; "Tick all", "Untick all"; a preview of the A4 page with a tick box on each slip; "Sheet 2 of 9 · slips 9–16 of 72".
- **Right:** Additional filters (side, location, language, added on or after); warnings (no contact number for a side; families with no Marathi name); "Before you print" tips (100% scale, print one sheet and scan it first); **Print 14 slips**.
- Families on the print list start ticked.

### E4. The printed slip
- Eight to an A4 page, about 97 × 70 mm each, dashed cut lines. Quiet and elegant: it sits inside a designed wedding card.
- Event name, "Pangat", family name large (Marathi first, English below), "Scan to tell us who's coming.", "Reply by 13th December 2026.", QR code, six-character code, "No smartphone? Call 98765 43210 and give your code."
- In Marathi, English or both. Black must print clearly. The QR code needs clear space around it.

## F. WhatsApp

Tabs: **Message** · **Distribution list** · **Time spent chasing**. A switch between **Invitation** and **Reminder** on the first two. Messages go from the host's own phone: Pangat opens WhatsApp with the text ready, and the host presses send.

### F1. Message
- Left: the text, editable by the owner only, with placeholders such as {name_mr}, {event_en}, {date_en} and {link}. **Save message**, **Back to the standard message**.
- Right: a preview for a real family, like a WhatsApp bubble.
- Each family gets the paragraphs in its own language.

### F2. Distribution list
- "Still to send · 42", with sent and replied counts. **To do / All**. Search. Every column sorts.
- Laptop table: tick, family and side, mobile, invitation mode, replied (Reminder only), invitation sent, reminders sent, button. Phones: cards.
- Buttons per family: **Send invitation**, **Send reminder**, **Send again**, "Opened in WhatsApp", or **Add to WA invitation** for a card-only family that has a mobile.
- **Send to ticked** walks through them: "Sending 3 of 12", the name, **Open WhatsApp**, **Skip**, **Stop**. Ends with "Done: WhatsApp opened for 11 families."
- **Share card with their name** (phones, Invitation only): prepares the card, then opens the phone's share sheet. "Preparing the card…", "Card ready: share now", "Card shared · share again".
- Families that have replied are left off. Reminders go only to families invited on WhatsApp, and still reach those with a function unanswered.
- Warning when some have no mobile. Note: Pangat knows WhatsApp was opened, not whether the message was sent.
- Empty: all invitations sent; everyone has replied; nobody on WhatsApp yet.

### F3. Time spent chasing
- Totals: hours and minutes, phone calls. Form: date, minutes, phone calls, note, **Log it**. History of entries with who logged them.

## G. To-do

Tabs: **Tasks** · **People helping**. Buttons: **+ Add a task**, **+ Add a person**.

### G1. Tasks
- Counts: to do, in progress, overdue, done. Filters: Open / Done / All; side; one person. Search by task, note, person or function.
- Each task: title, note, person and side, function, deadline (overdue stands out), a three-way status switch, send on WhatsApp, edit, delete.
- **Task form:** what needs doing, who, deadline, function (optional), note (optional), status.
- Empty: no tasks yet; every task here is done.

### G2. People helping
- Table: full name, side, mobile, open tasks, edit, delete. The owner and co-owners are listed automatically and are removed only in Event settings.
- **Person form:** full name, mobile, side. Helpers never sign in.

## H. Caterer numbers (owner only)

1. **Family's own guess:** a number per function, written down before replies come in. **Save the family's guess**.
2. **Pangat's number:** per function, the family's guess, Pangat now, Pangat frozen, veg and non-veg, and **To the caterer** (highlighted), which is the higher of the guess and the latest frozen number.
   - **Freeze the first count**, due the day before the caterer needs it.
   - **Freeze a revised count**, available after the first, until the caterer's last date for changes. Warns when that date has passed.
   - Freezing again asks first, because it replaces the earlier numbers.
3. **Counted on the day:** total, veg and non-veg per function (total only where there is no split). **Save counts**.
4. **Which number was closer?** Moves to the top once counts exist. A headline ("Pangat was closer for 2 of 3 functions."), how far off each was, two bars per function (shorter is closer), and Pangat's non-veg share against the day's.

## I. Expenses (owner only)

Tabs: **Summary** · **All expenses**. Buttons: **+ Add expense**, **Export to Excel**.

### I1. Summary
- Cards: Total; Paid (with a progress bar); Still due (with the next date); each side's share of the total.
- **Settle up**, for what has been paid so far: "Groom's side owes Bride's side ₹89,833", or "All square". Each side's share, what it has paid and the difference. **Record a settlement**. List of settlements, each with Remove. A last line gives each side's share once everything is paid.
- **Due in the next 14 days:** expense, vendor, split, amount, date; overdue stands out.
- Empty: "No expenses yet".

### I2. All expenses
- Search by item or vendor. Filters: function, category, who pays, status (Not paid, Part paid, Paid). Every column sorts. Phones: a Filter · Sort pop-up.
- Table: expense with vendor and phone; function; category; amount with discount and GST lines; who pays (a two-colour bar); paid and by whom; due and when; status; bill. A total row. Phones: cards.

### I3. Add or edit an expense (wide pop-up)
- What is it, vendor, vendor's phone, function (or General), category: Catering, Venue, Decor, Clothes, Jewellery, Gifts, Music, Photography, Printing, Travel and stay, Rituals, Other.
- **Amount:** price; discount in ₹ or %; GST None, 3, 5, 18, 40 or Other; GST extra or included. Live "Total to pay".
- **Who pays for it:** Bride's side only / Groom's side only / Shared. Shared splits by percentage or amount, with **Half each**, a two-colour bar and "Adds up to ₹…".
- **Payments:** a list with Edit and Remove; add date, amount, paid by (Shared only), how (UPI, cash, bank transfer, cheque, card) and note. Shows Paid and Still due.
- Rest due by (date). Bill or receipt: PDF or photo up to 20 MB, with View, Replace and Remove. Notes.
- **Add expense** or **Save expense**, Cancel, **Delete expense**.
- Errors: shares don't add up; payments come to more than the total.

### I4. Record a settlement (pop-up)
- Who paid whom, amount, date, how, note. Filled in with what is owed now.

## J. Event settings (owner only)

Tabs: **Event details** · **Functions** · **Owner and co-owners**.

### J1. Event details
- Event name in English and Marathi. Replies close on; moving it earlier warns that printed slips show the old date.
- The caterer's dates: first count needed by; changes accepted until.
- How "Expected" is worked out: of those who say yes, how many come (%); of families that never reply, how many come (%).
- Contact numbers printed on slips, one per side.

### J2. Invitation card (on Event details)
- Four cards: bride's and groom's side, each in Marathi and English. Uploaded or not; **Upload card / Replace card**, View, Remove. PDF, JPG, PNG or WebP, up to 20 MB.
- **Name on the envelope**, per card: a live preview (whole page or close-up) with a real family's name; small buttons for up and down, left and right, letter size, line space and line length; a tick to add "and family" / "सहपरिवार"; **Save and turn on**, Undo changes, Turn off.
- **Places in Marathi:** each place once, how many families are there, its Marathi name, Suggest. "Suggest the missing ones", **Save places**.
- **Guests' cards with their name:** "312 of 360 ready · 48 to make", **Make the 48 missing cards** (progress bar, Stop), **Delete all made cards**.
- **Download all:** side and language menus, **Save all in a folder**, **Download ZIP**.

### J3. Delete this event (bottom of Event details)
- A pop-up says what will be lost and that it can't be recovered. **Yes, delete the event** starts a 5-second countdown; Cancel stops it.

### J4. Functions
- One row per function (icon, both names, date and time, venue, food) that opens to edit: names, date and time, venue, map link, food (Veg and non-veg / Veg only / No food) and icon.
- Icon: one of 35, chosen from the name as it is typed; icons used by other functions are greyed out.
- Shows how many families are invited and have replied. A function with replies can't be deleted.
- **Add a function**, with "Invite all 180 families already on the list".

### J5. Owner and co-owners
- Table: name, email and mobile, role and side, last signed in, dashboard visits, edit, Remove. "Invited, not signed in yet" has **Send again**.
- **Invite co-owner** (pop-up): full name, email, mobile, side (Both, Bride's, Groom's; a full side is greyed out). Then "Tell them on WhatsApp" or Done.
- Up to 3 per side; a co-owner of both sides counts on each.

## K. Admin (owner only)

- **Clear a reply:** search; each family that has replied, with its answers, how and when it replied, and **Clear reply**. The confirmation shows what will be deleted. The family goes back to waiting; its link, QR code and code keep working.

---

# Part 3. What must not be lost

## 3.1 Outside the screens

- **WhatsApp messages:** invitation, reminder, a guest's correct link, a task for a helper, and a note to a new co-owner.
- **Emails:** confirm your account, reset password, you've been added as a co-owner, you've been removed.
- **Excel files:** guest list template, guest list export (with every function's reply), expenses export (expenses, payments, settle up).
- **Saved cards:** one PDF per family and language, named "Invitation card - Name (Marathi).pdf".

## 3.2 Rules behind the design

- Guests never sign in, and a guest never sees another family's name.
- A one-side co-owner never sees the other side's families. The database enforces this.
- Functions and dates can change; a printed QR code and short code belong to one family for good.
- Guests can reply or change a reply until the cut-off; hosts can at any time.
- A reply is yes or no, never "maybe".
- The guest's language choice is remembered for that family on that phone. "Both" opens in Marathi.

## 3.3 Cases every design should handle

- No Marathi name, no mobile, no location, no Guest Count.
- Very long names, in both scripts.
- One function or five; functions with no food or veg only.
- 0, 1 and 400 families.
- Loading, saving, saved, failed, empty and nothing found.

## 3.4 Not part of Pangat

Don't design these: automatic WhatsApp sending, online payments, seating plans, vendor management, invitation card design, guest logins, "maybe" replies, a separate children's count for weddings, or an app to install.
