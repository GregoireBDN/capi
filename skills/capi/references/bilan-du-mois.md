# Month-end review (« Bilan du mois »)

A guided review of a past month (by default the previous one, `YYYY-MM`), step by step, then closing it. One step at a time: sum up, propose, wait for the owner.

What the tools cannot do (values typed by hand, reopening a month, deleting): tell the owner what to do in the app (page « Bilan du mois »).

## Steps

1. **Where the review stands.** `month_close_status` (month) and `month_review` (month). Sum up what is left, step by step.
2. **Statements.** If accounts are not up to date at the end of the month or have a balance gap: `list_imports`, then ask for the file and follow [import-releve.md](import-releve.md) (or the owner imports it in the app). Run `month_close_status` again afterwards.
3. **Transactions to review.** `review_queue` (month). First the payments noted on the phone (« Paiements notés »): settle them before closing, one `categorize_transactions` per category, or without a category for those to keep as they are (preview first). Then the transfers that look like a repayment (« Remboursement de … ? »): ask the owner, then `link_repayment` with the transfer id and the items listed (preview first). A large debit marked « Prépayé 12 mois ? » may be a yearly fee: tell the owner, who declares it in the app. Then propose a category for each: `list_categories`, and `search_transactions` to see how similar transactions are already filed. Group those that go together and make one `categorize_transactions` per group (preview first). Point out:
   - moves between the owner's accounts (a transfer-kind category, or `kind: transfer` without a category);
   - one-off expenses or income (`mark_one_off`);
   - a merchant that comes back: propose a rule with `create_rule` (see [operations.md](operations.md#rules)).
4. **Subscriptions.** `subscriptions`: newly detected subscriptions, price changes in the month, upcoming renewals. Propose for each detection: keep it (`confirm`, with a clearer name, the fixed-cost flag, or `share` if the owner splits it with someone) or set it aside (`dismiss`). When the owner agrees, one `review_subscriptions` with them all: show the preview (a quarterly or yearly debit becomes a prepaid item, the monthly total before → after), then `confirm: true`. Cancelling is never part of the review. If the month has price changes or a charge after a cancellation, show them; once the owner says he has seen them, `update_month_review` (month, `recurringSeen: true`): preview, then `confirm: true`.
5. **Budget.** `budget_status` (month): planned income that did not arrive (or not in full), what the budget leaves to save, categories above and below their target. If the owner asks, a note on the transaction that explains a gap (`set_transaction_note`). If he shares a budget with someone, its end gives each shared line against its target and each one's part, never the other's operations.
6. **Savings.** `savings_and_goals`: what was saved against the target, and the envelopes (money set aside), each against its target.
7. **Investments and consistency.**
   - Investment accounts with no value at the end of the month (`month_close_status`): offer to update them with [placements.md](placements.md), or the owner does it in the app.
   - `integrity_checks` (month): list each point with its account and its day. **Fix nothing yourself**: explain what the point means and what the owner can check. One exception, once he agrees: a « Prévu » left beside its bank row, merged with `merge_expected` (see [operations.md](operations.md#a-prévu-beside-its-bank-row)).
8. **Next month's budget**, both sides:
   - Income: `budget_status` (next month) gives the planned income carried over, or proposed from the confirmed regular income (salary, benefits). Ask what changes (payslip, bonus).
   - Expenses: `budget_suggestions` (next month) and `budget_history`; propose realistic targets.
   - Then **a single** `set_budget_targets` (next month) with the income and the expense categories. Its preview says what the budget leaves to save: show it, wait for the agreement, then `confirm: true`.
9. **Closing.** Sum up what changed during the review and what is left. Offer a short note for the month (what stood out, decisions taken) and, if the owner agrees with its wording, save it with `update_month_review` (month, `notes`; preview first, it replaces the current notes). Then `close_months` (month) without `confirm`: show the preview (steps still open do not prevent closing), and only if the owner agrees, `confirm: true`. If older months are still open, offer `close_months` with `allBefore: true` (preview first). Reopening a month: in the app (« Bilan du mois › Rouvrir »).

## Example of a step summary

In the owner's language; synthetic labels:

> **Opérations à revoir (4).** Je propose : « CARTE 03/10 BOULANGERIE FICTIVE » → Alimentation ; « VIR LIVRET A » → virement entre tes comptes (ni dépense ni revenu) ; deux « PRLV ABONNEMENT FICTIF » → Abonnements, avec une règle « ABONNEMENT FICTIF » → Abonnements. Je te montre l'aperçu ?
