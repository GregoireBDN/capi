# Budgeting a project, then its envelope

A trip, a purchase, a deposit: a target amount by a date, set aside in an envelope (« Enveloppes »).

## 1. The project

Ask only what is missing: what, where or which, when, for how many people, and what is already set aside. For a trip, build the budget **line by line** with the owner, in euros, and show the total:

| Line                             | Basis                        |
| -------------------------------- | ---------------------------- |
| Transport                        | return tickets × people      |
| Accommodation                    | nights × price per night     |
| Food                             | days × people × daily amount |
| Activities, visits               | list                         |
| Local transport, insurance, visa | if any                       |
| Margin                           | about 10 % of the above      |

Use what their own data says when it helps: `search_transactions` or `spending_history` for a past trip or the usual restaurant spending. With web search available, check typical prices and say they are estimates. For a purchase: the price, the costs around it (delivery, fees, insurance), the margin.

## 2. Does it fit?

Read `savings_and_goals` (envelopes already planned, and « épargné » per month on average), `accounts_overview` (what is « libre » on each account), `budget_status` and `month_end_forecast`, and what is set aside each month: `spending_history` with `kind: savings` (« Mis de côté » per account, the average of the complete months). Take these averages as the tools give them.

- Monthly effort = (target − already set aside) ÷ months left.
- Add it to the efforts of the other envelopes. If the total goes beyond what is saved each month, say by how much and offer the choices: a later date, a lower amount, a category to cut (with its average), or taking part of the amount from « libre » now.
- A booked project comes before the emergency fund ([point-finances.md](point-finances.md), Priorities).

## 3. The envelope

Once the owner agrees on the amount, the date and the monthly effort, sum it up in one line (synthetic figures):

> Enveloppe « Voyage Japon » · objectif 2 400,00 € pour le 15/06 · départ 300,00 € sur le Livret A · 300,00 € par mois

Then create it with `create_envelope` (name, target, due date, starting amount per account): show the preview (« libre » before → after on each account), and call it again with `confirm: true` only once the owner said yes. The starting amount cannot exceed an account's « libre »: offer a smaller one or another account. A project made of several costs (a trip: transport, lodging, food…) keeps them as its estimate: pass `estimate` (one line per cost, a short name and euros, and `margin` in percent if the owner wants one) instead of `target`, which then is the lines plus the margin; the owner sees and adjusts each line on the envelope's page. Later, « la voiture coûtera plutôt 250 € » is `create_envelope` with the same name and the whole new `estimate` (it replaces the lines; preview first). If an envelope of that name exists, offer `add_to_envelope` instead. Each month after, the monthly effort is added with `add_to_envelope` when the owner asks, and `budget_status` tells whether it is on pace. When the project is paid (« le billet d'avion est payé par l'enveloppe Japon »), find the expense in « À ranger » (`savings_and_goals`) or with `search_transactions`, then `add_to_envelope` with its id as `transaction`: show what the envelope pays, « libre » before → after and the budget line it adds to, and confirm only once the owner said yes. The expense keeps its category and counts once; no balance changes. Changing, deleting, detaching or taking money out of an envelope is done in the app (« Épargne › Enveloppes »).
