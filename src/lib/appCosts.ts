import "server-only";
import type { AppCostChange } from "./appApi";
import { askKey, mergeSharers, sameExpense } from "./appCostForms";
import * as costs from "./costChanges";
import { hostBook, friendBook, refused, STALE, type Outcome } from "./costChanges";
import type { HostContext } from "./host";
import { advanceFrom, balances, dropOut, type SharedBook, type SharedExpense } from "./sharedExpenses";
import { setBill } from "./store/expenses";
import type { FriendContext } from "./store/friends";

// The app's changes to the costs. The rules are the website's (costChanges.ts);
// what is added here is for a phone: it may show an old page, and a try whose
// answer got lost is sent again.

/** How long a try without an answer may be found again. */
const AGAIN_MS = 15 * 60_000;

/** The expense a lost try left behind, so that it isn't added twice. */
function already(book: SharedBook, by: string | null, again: boolean | undefined, row: Parameters<typeof sameExpense>[1]): SharedExpense | undefined {
  return again ? book.expenses.find((e) => e.addedBy === by && Date.now() - Date.parse(e.createdAt) < AGAIN_MS && sameExpense(e, row)) : undefined;
}

export async function hostCost(host: HostContext, c: AppCostChange): Promise<Outcome> {
  const b = await hostBook(host);
  if (typeof b === "string") return b;
  const { book, families } = b;
  switch (c.do) {
    case "cost":
      if (c.splitting !== book.splitting) return STALE;
      return costs.saveExpense(b, c.cost, { same: sameExpense, twin: (row) => already(book, null, c.again, row) });
    case "cost-delete": {
      const e = book.expenses.find((x) => x.id === c.id);
      // Already gone is what they asked for.
      return !e ? undefined : e.version !== c.version ? STALE : costs.deleteExpense(b, c.id);
    }
    case "sharers": {
      if (c.start === book.splitting) return STALE;
      const rows = mergeSharers(book, families, c.rows);
      return rows ? costs.saveSharers(b, rows, c.start, c.shareOld) : STALE;
    }
    case "stop-splitting":
      return costs.stopSplitting(b);
    case "take-out": {
      // What the page said would happen has to be what happens.
      const put = balances(book).get(c.person)?.put;
      if (put !== c.put || dropOut(book, c.person, c.pick, c.still, put).share !== c.share) return STALE;
      return costs.takeOut(b, c.person, c.pick, c.still);
    }
    case "ask": {
      const now = askKey(book.ask, book.people);
      return costs.saveAsk(b, c.ask, (ask, asked) => {
        const mine = askKey(ask, asked.map((p) => ({ id: p.id, asked: true, askOwn: p.amount })));
        return mine === now ? "same" : now === c.seen ? "save" : "changed";
      });
    }
    case "ask-sent":
      return costs.askSent(b, c.person);
    case "advance":
      return advanceFrom(book, c.person) === c.had ? costs.addAdvance(b, c) : STALE;
    case "advance-undo": {
      const had = advanceFrom(book, c.person);
      return !had ? undefined : had === c.had ? costs.undoAdvance(b, c.person) : STALE;
    }
    case "settling":
      return costs.settleNow(b, c.on);
    case "paid":
      return costs.markPaid(b, { from: c.from, to: c.to, amount: c.amount });
    case "paid-undo":
      return costs.undoPaid(b, c.id);
    case "arrived":
      return costs.answerClaim(b, c.id, c.yes);
    case "upi":
      return costs.saveHostUpi(b, c.upi);
    case "bill":
      if (!book.expenses.some((e) => e.id === c.id)) return STALE;
      if (c.path === null) return (await setBill("shared_expenses", host.event.id, c.id, null)) ? undefined : STALE;
      return costs.attachBill(host.event.id, c.id, c.path);
    default:
      return "You host this event, so add and change its costs as the host.";
  }
}

export async function friendCost(friend: FriendContext, userId: string, c: AppCostChange): Promise<Outcome> {
  const b = await friendBook(friend, userId);
  if (typeof b === "string") return b;
  switch (c.do) {
    case "my-cost":
      return costs.saveOwnExpense(b, c.cost, { same: sameExpense, twin: (row) => already(b.book, b.me.id, c.again, row) });
    case "my-cost-delete":
      return b.book.expenses.some((e) => e.id === c.id) ? costs.removeOwnExpense(b, c.id, c.version) : undefined;
    case "i-paid":
      // Marked already: show that, rather than a problem.
      return b.book.claims.some((x) => x.from === b.me.id && x.to === c.to && x.kind === c.kind) ? undefined : costs.sayPaid(b, c);
    case "i-paid-undo":
      return costs.unsayPaid(b, c.id);
    case "arrived":
      return costs.answerOwnClaim(b, c.id, c.yes);
    case "upi":
      return costs.saveOwnUpi(b, c.upi);
    case "bill": {
      const e = costs.own(b, c.id);
      return refused(e) ? e : c.path === null ? "Only the host can take a bill off." : costs.attachBill(b.eventId, e.id, c.path);
    }
    default:
      return "Only the host can change that.";
  }
}
