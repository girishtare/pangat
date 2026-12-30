# Pangat: wedding features

What Pangat does today for a wedding, the only kind of event that can be created. Checked against the code on 30 December 2026. Why things are the way they are is in `CLAUDE.md`; how to run it is in `README.md`.

## 1. Accounts and access

- **Sign-up:** anyone can sign up with Google or with email and password. Email sign-ups are confirmed by email, and passwords can be reset.
- **Owner:** whoever creates the event, up to 10 events per account.
- **Co-owners:** up to 3 per side, covering the bride's side, the groom's side or both (a co-owner of both counts on each). A one-side co-owner sees only that side, and the database enforces this.
- **Owner-only tabs:** Caterer numbers, Expenses, Event settings and Admin. Co-owners get Dashboard, Guest list, Slips, WhatsApp and To-do.
- **Guests never sign in.**

## 2. Creating a wedding

- The host enters the name (English and Marathi), the wedding date and an optional reply cut-off. The default cut-off is 15 days before the wedding, 11:59 pm.
- It starts with Haldi (the day before), Wedding and Reception, which can then be edited.
- **Suggest Marathi** fills in Marathi names. Nothing is saved until the host saves, and Undo restores the old text.

## 3. Event settings (owner)

- **Event details:** names, cut-off, show-up percentages, a contact number per side and the caterer dates.
- **Functions:** add, edit or delete. Each has a name, time, venue, map link, its own icon and a food choice (veg and non-veg, veg only, or no food).
- **Invitation cards:** one per side and language, as a PDF or an image.
  - The owner places the guest's name and place on the envelope page.
  - Place names can be stored in Marathi.
  - Named cards for every household can be made ahead, then downloaded as a ZIP or saved to a folder.
- **Owner and co-owners:** invite, edit, resend the invitation or remove. Shows last sign-in and dashboard visits.
- **Delete this event:** has a 5-second countdown and can't be undone.

## 4. Guest list

- One household = one card = one link, one QR code and one six-character code.
- **Each household has:** name, side, mobile (with country code), location, language, functions invited to, invitation mode (card, WhatsApp or both), Guest Count and notes.
- **Adding:** one at a time, or by Excel, CSV or paste (up to 1,000 rows at a time). Every row is checked, and duplicates are caught.
- **Finding:** search as you type, sort by any column, 50 households a page.
- **Tracking:** card and WhatsApp "sent" ticks, reply status, and a flag for replies above the Guest Count. The flag never blocks a guest.
- **Household page:** edit details, record a reply on their behalf (even after the cut-off), copy the link and download the patrika. A household that has replied can't be deleted.
- **Export to Excel:** includes every function's reply.
- **Wrong-link queue:** guests who said "not us" wait here for a host to send the right link or dismiss them.

## 5. Guest reply page

- Opens from the QR code or link, in Marathi or English. Guests can switch language, and the choice is remembered per household on that phone.
- **Steps:** "Is this you?", then a reply for each function, then a summary.
- **Each function asks:** coming or not, how many (up to 30), how many non-veg, and arrival (early, on time or late). The non-veg question appears only where both foods are served.
- Guests can open, save or share their card. When cards are made ahead, they open on the page itself.
- Replies can be changed until the cut-off. After that, the page shows the family's contact number.
- **"Not us":** the guest leaves a mobile number and is told nothing about any match.

## 6. Printed slips

- Eight per A4 sheet, each with the household name, QR code, short code, reply-by date and a number to call for guests without a smartphone.
- Each slip prints in Marathi, English or both.
- **Three tabs:** Print list, Language and Print slips (with filters and a sheet preview).
- WhatsApp-only households get no slip.

## 7. WhatsApp

- Messages go from the host's own phone. Pangat opens WhatsApp with the text filled in, and the host presses send.
- **Two texts:** invitation and reminder, both editable by the owner, with a preview. Each household gets its own language.
- **Distribution list:** shows who is still to be sent, with "Send to ticked" to go through them one by one.
- **Who is left off:** households that have replied. Reminders go only to households invited on WhatsApp, and still reach those with a function unanswered.
- **Share card with their name:** attaches the card itself, on phones.
- **Time spent chasing:** a log of minutes and calls.
- **Limit:** Pangat records that a message was opened in WhatsApp, not that it was sent.

## 8. Dashboard

- **Per function:** expected and confirmed people, veg and non-veg, and households that said yes, no or haven't replied.
- Switch between both sides, the bride's or the groom's (one-side co-owners see only theirs).
- **Expected** = confirmed people × 90% + people on unanswered cards × 40%. An unanswered card counts its Guest Count, or the function's average people per "yes" if it has none. Both percentages are starting guesses the owner can change, and the working is shown on the page.

## 9. Caterer numbers (owner)

1. Record the family's own guess.
2. Freeze Pangat's number for the first count, and a revised one later if needed.
3. The caterer gets the higher of the family's guess and Pangat's latest frozen number.
4. Enter the counts on the day. Pangat shows which number was closer and how accurate the non-veg share was.

## 10. To-do

- Tasks have a person, deadline, optional function, note and status (to do, in progress, done). Overdue tasks are flagged.
- Helpers don't sign in. A host sends them their task on WhatsApp.

## 11. Expenses (owner)

- **Each expense has:** a category, function, price, discount, GST, due date, notes and a bill.
- **Who pays:** the bride's side, the groom's side, or shared by percentage or amount.
- Record payments and settlements. Pangat works out who owes whom for what has been paid so far.
- Summary, due-soon list, filters and Excel export.

## 12. Admin (owner)

- **Clear a reply** puts a household back to waiting. Its link, QR code and short code still work.

## Not included

- **Messaging and payments:** automatic WhatsApp sending and online payments.
- **Planning:** seating and vendor management.
- **Guest side:** guest logins, "maybe" replies and a separate children's count.
- **Platform:** a native app.
