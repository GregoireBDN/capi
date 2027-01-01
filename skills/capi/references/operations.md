# Transactions, rules and shared expenses

The tools describe their own arguments; this file says when to use which, and what to watch out for.

## Entering a transaction

`add_transaction` for an expense, an income or a transfer the statement does not have yet (« 12,50 € à la boulangerie hier »).

- Someone else paid (« Camille a payé l'essence, 80 €, je lui dois 30 % »): never `add_transaction`, it would record a plain expense with no debt. Use `paid_for_me`, see « Shared expenses ».

- The category decides the kind (expense, income, transfer): pick the category, not the kind. Without a category the transaction goes to « À revoir ».
- Paid with the meal-voucher card: the meal-voucher account (« Titres-restaurant »), and its monthly credit too (income).
- Paid with a gift card: its account (type « carte cadeau »), any category, never more than what is left on it. A gift card is created in the app, with its amount; it closes by itself once spent or expired.
- The date is today in Europe/Paris unless the owner says otherwise, never in the future.
- The preview shows transactions already there on the same day with the same amount: one blocks the entry until the owner confirms it is a different one.
- When the statement is imported, the bank's line replaces the entered one and keeps its category and note.
- Exceptional (left out of averages): `mark_one_off` once it is entered.

### A receipt photo

The owner sends a photo of a receipt the phone could not read (crumpled, faded, a foreign one): you read it, Capi never sees the image.

1. Read the merchant (the name at the top, not the street or the till), the day printed on it and the amount actually paid (« Net à payer », « À payer », else « Total » TTC; never « Sous-total », « Total HT » or a VAT line). Copy the amount digit for digit as text.
2. Anything you cannot read for sure (a blurred total, two possible days, no total at all): ask, never guess. No day printed: today. A day in the future or more than a year back: ask.
3. Account: ask which card paid if the owner has several, else the checking account. A foreign currency: say the amount in its currency and ask what the statement debited, or leave it to the statement import.
4. `add_transaction` with the category the merchant suggests (or none: it goes to « À revoir »), preview, then `confirm: true` after their yes. A preview that shows the same amount on the same day is very likely the same payment already captured from the phone or imported: say so before confirming.
5. Never copy the receipt's other lines (card number, address, cashier's name) anywhere, and do not keep the photo: `file_document` takes PDFs only and the owner did not ask for it.

- « En fait c'était 14,50 € » on a transaction entered by hand: `add_transaction` with its `id` and only what changes (amount, date, label, account); the preview shows before → after. An imported line never changes (the bank's values).

## Filing

- `categorize_transactions`: filed by hand, a rule will not rewrite it; it leaves « À revoir » and takes the category's kind. To change the kind, choose a category of that kind.
- Payments noted on the phone (« range mes paiements de la semaine »): `review_queue` lists them under « Paiements notés ». Propose a category for each, then `categorize_transactions` with their ids, one call per category; without a category they are kept as they are. Either way they leave « Paiements notés » for good. A wrong or declined payment is deleted in the app, and a card without its account is placed there first.
- A move between the owner's accounts: a transfer-kind category, or no category with `kind: transfer`. Never an expense or income category.
- `mark_one_off`: an exceptional expense or income (left out of averages and subscription detection), or back to normal.
- `set_transaction_note`: a free note.

## A « Prévu » beside its bank row

Capi replaces an expected charge (« Prévu ») with its bank row by itself when only one fits. When it could not tell, both count: `integrity_checks` lists it with its id and the rows it may be.

1. `merge_expected` with the « Prévu »'s `id` alone lists the bank rows of the same account and amount, at most 5 days away. « autre nom » means only the amount and the days agree: ask the owner which one it is, never choose.
2. Again with `bankId`: the preview. The bank row keeps its amount, day and label, and takes the category, note, share with its repayments, subscription, envelope, receipt and one-off flag.
3. Values that differ are listed: ask which to keep, one by one. Those of the bank go in `keepBank`, the others come from the « Prévu ». Preview again with them, then `confirm: true` once he agrees.

A closed month refuses: he reopens it in the app. It cannot be undone alone: say so before confirming.

## Rules

Read the rules first: `list_rules` (with `category` to narrow it) gives each rule as a sentence, its rank in the evaluation order, its matches over 12 months and the conflicts (which rule wins). Before proposing a rule, check that none already does it, or that editing one with `update_rule` (pattern, category, turn it off) is not the better fix. Deleting a rule or making another one win (« Faire gagner cette règle ») is done in the app.

`create_rule`: transactions whose label contains the pattern get the category.

- Take the stable part of the label (the merchant's name), never a date, a card number or a mandate reference.
- The most precise rule wins; transactions filed by hand are never rewritten.
- The preview says how many transactions match and the conflicts with existing rules: sum them up.
- By default a new or edited rule applies to the next imports only; ask before applying it to existing transactions.

## Refunds

A refund is never a category. Money in that pays back a spending (health insurance, a returned purchase) is filed in the **expense category it pays back** with `categorize_transactions`: it then lowers that spending instead of counting as an income. When the owner does not know what it pays back, leave it for review rather than guess. Money a person sends back for something shared: `link_repayment`. Find them with `search_transactions` and `kind: refund`.

## Splitting a transaction

`split_transaction`: parts by category that add up exactly to the transaction's amount. Each part has its category's kind: an incoming part in an expense category is a refund of that category (e.g. a 60 € transfer received that repays 20 € of restaurant and keeps 40 € of income). A transfer category does not mix with the others. Undoing it: in the app, or `categorize_transactions` with a single category.

## Shared expenses

- **I paid for someone**: `share_expense` (half, equal parts or an amount each). The owner's spending then counts only their part; each share shows in `owed_to_me` until it is repaid. A new name becomes a contact.
- **A category always shared** (« 60-40 sur les courses », #1879): set in the app, on the person's page in Contacts. Every expense filed in it is shared by itself, so never `share_expense` it again unless the owner wants other people or parts; « Juste pour moi », for one expense, is in the app too. `subscriptions` says « partagé par sa catégorie ».
- **Someone paid for me** (« Quelqu'un a payé pour moi »): `paid_for_me` with who paid, the whole bill, the owner's part (euros, « 30 % », « moitié » or « 1/3 » for equal parts), an expense category and the day (today by default, never in the future). His part becomes his spending, with no account, and what he owes them shows in `owed_to_me` (« Je dois ») and on their page in the app, netted with what they owe him. Never `add_transaction` for this. A charge they pay every month (a shared gym membership): `monthly: true`, the same debt then comes back on that day each month until « Arrêter » in the app. When this month is already settled and they pay for him from next month on, give next month's day as `date` (up to a year ahead, monthly only): nothing is owed before it. Changing or deleting a debt is done in the app.
- **A shared subscription**: `review_subscriptions` with `share` on the confirmed debit (contact, `percent` or `amount` per charge, optional `from` month): each charge from then on gets their part, in `owed_to_me`. Works in the same call that confirms a detection. Stopping a share is done in the app.
- **A shared income** (#950, e.g. the housing benefit that is half the partner's): `review_subscriptions` with `share` on the confirmed recurring credit, the same way. Each credit from then on gets their part as what the owner owes them (`owed_to_me` lists it under « Ce que je dois », « sa part du revenu de … »), his income counts only his part, and it nets at once with what they owe him. A single credit is shared in the app (« Partager ce revenu » in its editor).
- **Someone repays me / I repay someone**: `link_repayment` on the transfer. The linked part is neither income nor an expense; the rest of the transfer keeps its category.
- **Where things stand**: `owed_to_me` (with a contact for the detail and the ids). Nothing to offset: the net per person is what is left to transfer, both ways.
- **Letting a debt go**: `forgive_debt` on an item id, all or part of what is left, only when the owner asks for it in this conversation (« laisse tomber les 10 € de Camille »), never on your own or as a step of a review. Show the preview, wait for their yes; the client then asks them to approve the call itself. Claiming it again is done in the app (« Réclamer à nouveau »).
- **Fuel shared with someone** (« Essence », when the owner speaks of a car, a trip or « combien je dois d'essence »): `fuel_month` gives this month and last month for each share: the pot by car, who owes whom, what was noted and whether the month is already shared out. To note something, `note_fuel_trip` with the `kind` the share's mode takes: « Chacun sa voiture » → `kind: other_car` (« j'ai pris l'autre voiture samedi »: `car` taken, `km`, `date`); « Au km » → `kind: extra` (a habitual trip made once more, `trip` by its name, `car` only if another one) or `kind: away` (« Sans voiture » this month, `who`: `me` or `contact`). « Moitié » and a percentage take nothing. Show the preview (the parts before, and after when Capi can say), wait for their yes. A month already shared out never changes; removing a trip, cars, modes and habitual trips stay in Réglages › Voitures.
- What others owe never counts in net worth: it is shown beside it.

## Changing a subscription's plan

« Changer d'offre » (moving to a higher or lower plan): `review_subscriptions` with `plan` (new `amount` per charge, `cadence`, `starts_on` = the new plan's first charge, optional `credit` left from the old plan, all from the invoice or what the owner says). Account, merchant, share and history stay. A prepaid or cancelled subscription changes plan in the app. Adding a subscription by hand before its first charge is done in the app.

## Cancelling a subscription

1. **Recap**: `subscriptions` lists what is paid every month or year, the renewals and the cancelled ones. Point out what looks unused or has gone up, and ask; never decide for the owner.
   Its « Payés chaque mois, pas suivis » lists charges paid twice at the same price a month apart, whatever their category, that Capi does not follow, with their full bank label. « Abonnements » is no category: a subscription is filed by its subject (Loisirs, Numérique, Télécom…). One that « ressemble à » a followed subscription is usually that subscription with a label cut by the bank (« PAIEMENT CB … 7,99 EUR »): tell the owner to open it on Abonnements and tap « C'est … », or « Suivre » / « Pas un abonnement »; there is no tool for it.
2. **The date**: when the owner says they cancelled, or shows a cancellation email or document (read with the client's own mail or Drive connector), take the first day with no charge from it, e.g. the end of the paid period. If none is given, ask.
3. **Cancel**: `cancel_subscription` with the name and that date, only when the owner asked for it in this conversation, never on your own or as a step of a review. Show the preview, wait for their yes; the client then asks them to approve the call itself.
4. A charge after that date is flagged by `subscriptions`: tell the owner, the cancellation may not have gone through. Reactivating is done in the app (« Réactiver »).
