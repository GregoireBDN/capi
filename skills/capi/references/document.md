# A PDF the owner gives you

The owner drops a PDF in the conversation (a bank statement, a payslip, another paper) and wants it « dans Capi ». You read it; Capi gets only the values, and the PDF itself goes to the vault (« Documents »), sealed for the owner. Capi reads a CIC statement and the owner's payslip by itself: dropped on « Relevés » in the app, they need no conversion; say so when the owner is at the app anyway.

## 1. What is it

Read the first page and say in one line what it is: a statement (which bank, which account, which period), a payslip (which month), or something else (an invoice, a contract, a tax notice). When unsure, ask. Never repeat in the conversation an account number, an IBAN, a social security number, an address or anyone's name from the document: name the account as Capi does (`accounts_overview`), the month, the employer.

## 2. The values

- **Bank statement**: follow [import-releve.md](import-releve.md): convert it to the standard format (`date;amount;label;balance`), `preview_bank_import` with `content`, show the preview, `commit_bank_import` with `confirm: true` once the owner agreed. Only checking and savings accounts take a statement; for an investment statement, follow [placements.md](placements.md).
- **Payslip**: `add_payslip` with the figures as printed, in euros as text, digit for digit:

  | Argument       | On the payslip                                                |
  | -------------- | ------------------------------------------------------------- |
  | `month`        | the month of the pay (« Période »), `YYYY-MM`                 |
  | `employer`     | the employer's name                                           |
  | `gross`        | « Salaire brut »                                              |
  | `netBeforeTax` | « Net à payer avant impôt sur le revenu »                     |
  | `incomeTax`    | « Impôt sur le revenu prélevé à la source » (`"0"` when none) |
  | `netPaid`      | « Net payé », what reaches the bank                           |
  | `netTaxable`   | « Net imposable » (the month's, not the year's running total) |
  | `paidOn`       | the day it was paid (« Paiement le »), `YYYY-MM-DD`           |

  Show the preview: it says whether the month is already there (Capi never replaces it: the owner changes it in « Salaire »), what does not add up, and the salary bank row it will be linked to. A payslip is information, never income: the salary counts through its bank row.

- **Anything else**: no values to enter; go to step 3.

If a figure is unreadable (a scan, a cut line), say so and ask; never guess.

## 3. Keep the PDF

Offer to keep the original: `file_document` with the `kind` (`bank_statement`, `payslip`, `other`, or `cancellation` for a provider's cancellation letter, with `subscription`: its name or id, a confirmed one), a short title without amount or number (« Fiche de paie novembre 2026 », « Relevé CIC octobre 2026 »), the `month` it covers and, for a statement, the `account`. Give `filePath` on the owner's machine, or `contentBase64` (the PDF in base64) on the remote connection. Preview first, then `confirm: true`.

The vault is **write-only for you**: the PDF is sealed to the owner's key, no tool lists, opens or deletes a document, and Capi itself cannot read it until the owner unlocks the vault in the app (« Documents », after a fresh sign-in). If the owner asks you to read a document back from Capi, say it is not possible and ask them to drop it in the conversation again.

## 4. End

One line per thing done: what was imported or added, and that the PDF is in « Documents ». Nothing of the document's content beyond the figures the owner needs.
