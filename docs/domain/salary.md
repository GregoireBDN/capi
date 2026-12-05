# Salary and payslips (#791)

Epic #788 (PDF import). Code: `apps/api/src/payslips/`, migration `0086_payslips`, page `/salary` (`apps/web/src/components/payslips/`).

## In short

Three pieces agree each month:

1. **« Mon salaire »**: the amount the owner sets by hand, always shown (0 € when none), effective-dated « à partir de » a month (a raise without a payslip). It is the planned income of the `salary` income category (`budgets`, #315), so the budget and the forecast read the same figure. Set with `PUT /api/budgets/:categoryId`, 0 € is `DELETE` from that month.
2. **The payslip** (`payslips`), optional: gross, net before income tax, income tax withheld, net paid, net taxable, paid on. Information only, **never income**: nothing in `transaction_lines`, budgets, statistics or the forecast reads it.
3. **The bank row**: the salary itself, the only income. A payslip may link it: money in of exactly the net paid (trigger `payslips_link_is_the_pay`). The bank row of the net paid within 5 days of `paid_on`, not linked to another payslip, is **proposed, never linked silently**; deleting the row, or changing its amount, unlinks (FK `ON DELETE SET NULL`, trigger `transactions_unlink_payslip`); a new net paid on the payslip unlinks too.

`GET /api/payslips?year=` gives the salary (`salary`), each month of the year up to the current one (`months`: salary, what came in under « Salaire », the payslip, `status` `match` / `gap` / `none`), the payslips with their link or proposal, and the year's totals (gross, net taxable). A payslip whose net paid differs from the salary offers « Passer à … » (the salary from that month on), never applied by itself.

## Database rules

One payslip per employer and month (unique on the employer's blind index, the employer being encrypted, #569), one per bank row; gross > 0, every amount ≥ 0, net paid and net before tax ≤ gross, tax ≤ net before tax, `paid_on` from 31 days before the month to the end of the second month after. Owner, composite key to `transactions`, RLS and `payslips_not_for_admins` like every private table.

## API

`GET /api/payslips`, `GET /api/payslips/:id`, `POST /api/payslips/preview` (writes nothing: an existing payslip of that employer and month, `net_does_not_add_up`, `same_month`, the proposed bank row), `POST /api/payslips` (after the preview, `transactionId` to link the proposed row), `PATCH /api/payslips/:id` (`transactionId: null` unlinks), `DELETE /api/payslips/:id`. Tokens read, preview and create (MCP #794); the rest is session only.

## Screen

« Salaire » in « Avoirs » (the owner's « B · Barres », 2026-12-05): the salary in large with « Modifier », the year's net taxable and gross, then one card per month: a disc (green ✓ when the salary, the payslip and the bank row agree, amber ⚠ on a gap, grey when nothing yet), the amount, and with a payslip a bar of the gross (net paid green, tax amber, charges grey) and the link (green, or « Relier »). Adding a payslip takes two steps: the fields, then « Vérifier » shows the check and the bank row to link (a switch).
