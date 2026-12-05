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

`GET /api/payslips`, `GET /api/payslips/:id`, `POST /api/payslips/preview` (writes nothing: an existing payslip of that employer and month, `net_does_not_add_up`, `same_month`, the proposed bank row), `POST /api/payslips` (after the preview, `transactionId` to link the proposed row), `PATCH /api/payslips/:id` (`transactionId: null` unlinks), `DELETE /api/payslips/:id`, `POST /api/payslips/read` (a payslip PDF, multipart `file`, read on the server: the fields and their preview, nothing written, #792). Tokens read, preview and create (MCP #794); the rest is session only.

## Reading the payslip PDF (#792)

`payslips/pdf/payslip-pdf.parser.ts`, on the text of `imports/pdf/pdf-text.ts` (#790): one reader per payroll layout, only the owner's so far, the « bulletin clarifié » whose first line is a hidden index `…##BULLETIN##MM-YYYY##…` (Silae-like; the PDF itself names no software). It reads the month (index line), the employer (first line of the block above « Siret »), « Salaire brut », « Net à payer avant impôt sur le revenu », « Impôt sur le revenu prélevé à la source - PAS » (its last amount), « Net payé » (checked against the footer « Net payé : … euros »), « Net imposable » (the « Mensuel » amount under that header) and « Paiement le dd/mm/yyyy ». Amounts like `2 651.52` go to cents without floats. A missing field refuses the file, never guessed; the other documents of a leaving month (« solde de tout compte », « certificat de travail ») are skipped, two payslips in one file are refused. Sums that do not add up are not fixed: the preview flags them (`net_does_not_add_up`). Fields breaking a payslip rule come back with `preview: null`, for the owner to correct. Any other layout is a 400 `Unrecognised payslip format` pointing to Claude (option C of the PDF study). Specs build a synthetic payslip in the test (`payslips/testing/payslip-pdf-fixture.ts`); never a real one. The PDF is not kept until the document vault (#789) exists.

## Screen

« Salaire » in « Avoirs » (the owner's « B · Barres », 2026-12-05): the salary in large with « Modifier », the year's net taxable and gross, then one card per month: a disc (green ✓ when the salary, the payslip and the bank row agree, amber ⚠ on a gap, grey when nothing yet), the amount, and with a payslip a bar of the gross (net paid green, tax amber, charges grey) and the link (green, or « Relier »). Adding a payslip takes two steps: the fields, then « Vérifier » shows the check and the bank row to link (a switch). « Lire le PDF », at the top of the new payslip sheet, fills the fields from the PDF and goes straight to the check.
