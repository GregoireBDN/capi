# Finance review (« point sur mes finances »)

A full picture of the owner's money, their projects, and a short plan that respects both. General guidance from their own figures, not regulated investment advice: explain principles and trade-offs, never tell them to buy a given product.

## 1. Facts first (read only)

Call, in one go: `accounts_overview` with `months: 12` (net worth over the year), `savings_and_goals`, `spending_history` (expenses) and `spending_history` with `kind: income`, then `kind: savings` (last 12 months each), `budget_status`, `subscriptions`, `owed_to_me`, `list_investment_accounts`, `month_end_forecast`. Every figure below is read from them: say which, never recompute it. Then give, in a few lines each:

- **Income, spending and what is saved**: the « Moyennes par mois (mois complets) » of `savings_and_goals` (3, 6 and 12 months): income, spending, « épargné » (income − spending, transfers excluded) and the savings rate (« taux »). Where income comes from: `spending_history` `kind: income`, by category with its average; where the savings went (« Mis de côté » per savings account or investment): `spending_history` `kind: savings`.
- **Fixed costs**: the confirmed recurring debits per month of `subscriptions` (subscriptions, fixed costs), as a share of the average income.
- **Emergency fund** (« matelas de sécurité »): the « Libre sur les comptes bancaires » line of `accounts_overview` (balances minus envelopes; without it, no envelope exists and every bank balance is free), counted in months of the average spending. Rule of thumb: 3 to 6 months; more with irregular income.
- **Net worth over time**: the month ends and the change over the year from `accounts_overview` (`months`), cash and investments apart; for a longer view, `months: 36` or more.
- **Envelopes**: each one, its amount against its target and date, on pace or late.
- **Investments**: value by type (PEA, compte-titres, life insurance, employee savings, crypto), invested vs value and result, as `list_investment_accounts` gives them (crypto per asset), and their share of net worth.
- **Owed**: what others owe, never counted in net worth.
- Say how far the data goes. If the last import is old, say the review is only indicative.

## 2. Ask before advising

Always ask, in one message, before suggesting anything:

1. **Projects to come** (trip, purchase, move, car, deposit for a home…): what, about how much, when, and whether it is **booked / committed** or only **wished**.
2. Anything that will change income or spending soon (new job, end of a loan, a birth…).
3. For the investor profile, if they want one: how long the money can stay invested (horizon), what they would do if it fell 20 % in a year (sell, wait, buy more), whether they may need it at short notice, and how much they know about what they hold.

## 3. Priorities

Apply them in this order, and say so:

1. **Booked or committed projects are funded first**, even when the emergency fund is short. A trip already booked is kept: never advise dropping it to fill the fund.
2. **The emergency fund is built in parallel** with what is left each month, until it reaches its target. Give the monthly amount and the date it will be reached.
3. **Wished projects** next, by date: each gets a monthly effort; if the total does not fit, show the choices (move a date, lower an amount, spend less in a named category, with its average).
4. **Investing** only what is beyond the fund and the projects' needs, for money not needed for years.

Every monthly amount must fit in what the owner actually saves (step 1). If it does not, say by how much and propose the choices; never a plan that only works on paper.

## 4. Investor profile (on request)

From their answers, name a profile in plain words (prudent, balanced, dynamic) and compare it with what their investments show: split by type, concentration (one line or one coin making most of the total), crypto share, money left on low-yield accounts beyond the fund. Explain the principles (diversification, horizon, fees, PEA after 5 years, life insurance after 8) and what would bring their holdings closer to their profile, without naming a product to buy.

## 5. Plan

End with a short plan: one line per project and for the fund, with amount, date and monthly effort, then what to watch out for (a category drifting, a subscription to question, a late envelope). Each project becomes an envelope, created with `create_envelope` once the owner agrees: follow [projet.md](projet.md), one project at a time. Last, the monthly amount the plan saves becomes the savings target: `set_budget_targets` with `savingsTarget` only (preview, then `confirm: true` once they agree).
