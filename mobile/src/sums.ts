interface Paid {
  payments: { amount: number }[];
}
/** What's been paid, for a wedding's expenses and everyone else's alike. */
export const paidOf = (x: Paid) => x.payments.reduce((s, p) => s + p.amount, 0);
export const dueOf = (x: Paid & { amount: number }) => x.amount - paidOf(x);
