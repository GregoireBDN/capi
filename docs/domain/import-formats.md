# Import formats and profiles

The app's standard CSV formats and the import profiles saved per source (#431, [ADR 0007](../adr/0007-import-profiles.md)). The domain rules of [`CLAUDE.md`](../../CLAUDE.md) apply: amounts become integer cents without a float, dates stay calendar dates, imports are idempotent and go through a preview.

Every bank file reaches the same pipeline (`apps/api/src/imports/`): a **reader** turns it into rows (date, value date, signed cents, running balance, label), then dedupe, continuity check, reconciliation and categorization run unchanged. The CSV readers, told apart by the file's header or its first and last lines, tried in this order:

1. a **saved import profile** whose header is exactly the file's;
2. the **CIC export** (`Date;Date de valeur;Débit;Crédit;Libellé;Solde`, see CLAUDE.md);
3. the **standard format** below;
4. the exports of **BNP Paribas**, **LCL** and **Trade Republic** ([below](#banks-that-write-more-than-a-header-and-rows-1653-1654)).

A file none of them reads is refused with `400 Unrecognised CSV format`; on the Relevés page the owner then maps its columns and the mapping is saved as a profile. Through the MCP, Claude converts the statement (another bank's export, a PDF, a pasted table) into the standard format instead.

A **PDF** (recognised by its first bytes, `%PDF-`) goes to the CIC statement reader instead (#790, below); any other PDF is `400 Unrecognised PDF format`.

## Banks that write more than a header and rows (#1653, #1654)

**No real file of these five banks was seen**: the layouts come from public pages (named in each parser, read 2026-12-29) and the specs from synthetic files (`imports/testing/bank-files-fixture.ts`). So each layout is recognised strictly: a file that differs is « format inconnu » and mapped or refused, never read askew. A real anonymised sample is worth more than any of this: fix the layout from it.

- **Column names below the account's own lines** (La Banque Postale, Crédit Agricole, a version of BNP Paribas): the header is the first line that names a date, a label and an amount (or a debit and a credit), followed by a line whose date reads, or by nothing (`profiles/header-line.ts`, among the first 20 filled lines). A file whose first line names them reads as before. The file is then mapped once like any other bank's, and its profile holds those names. The lines above are named by their numbers in the ignored columns (« lignes 1 à 7 »): their account and balance are never shown, stored or logged. The names found a second time further down are a second account: the file is refused (`holds several accounts`).
- **BNP Paribas, no column names** (`bnp_csv`): a first line with the account, its masked number (`****1234`), a date and the balance, then `date;code;short label;label;signed amount`, `;`, `dd/mm/yyyy`, `,` or `.` as decimal mark. The label is the short one then the long one (`PRLV SEPA` + who).
- **LCL, no column names** (`lcl_csv`): a last line, often a first one too, with a date, a balance and the account's number; between them `date;signed amount;type;cheque number;…label…`, the label's column changing with the type (the first text after the cheque's number, and the text beside it). A cheque without text is « Chèque <number> ». Two account numbers: refused. The `;` and the empty cells are assumed.
- **Trade Republic** (`trade_republic_csv`), one CSV for the cash and the securities, recognised by its columns: the cash effect is `amount + fee + tax`, each signed with six decimals, summed exactly (`sumExactToCents`); a sum that is not whole cents is an invalid line, never rounded. `CASH` rows are operations. `TRADING` and `CORPORATE_ACTION` rows with money are moves to or from the investments: a `transfer` to review, never an expense or an income, unless a rule files them (`ParsedRow.ownMove`). Rows of securities without money (`DELIVERY`, a split) and rows of another account than `DEFAULT` are left out, their count listed with the ignored columns (« Pas importé de ce fichier » once lines are among them, `ignoredTitle`). Another currency, an unknown category, a delivery with money or a buy that brings money in are invalid lines. **The other person's IBAN is never kept**: neither its column nor its copy in the description, on a row or on an invalid line. Positions are not fed from this file.
- What these files say of the balance does not feed the continuity check: nothing tells which rows it covers.
- Sources `bnp_csv`, `lcl_csv`, `trade_republic_csv`: migration `0136`. Re-importing a file finds every row already imported.

## CIC statement PDF (#790)

The CIC « Relevé et informations bancaires » PDF, read **on the server**: nothing is sent anywhere (option A of the PDF study, epic #788).

- **Text**: `imports/pdf/pdf-text.ts` reads each page's text pieces with their position (pdf.js, `pdfjs-dist` pinned, without its native canvas binding: `ignoredOptionalDependencies` in `pnpm-workspace.yaml`). At most 60 pages and 60 000 pieces; a PDF with a password, without text (a scan) or broken is a 400 naming the reason only, never the file's text. **Never in the API process** (#820: 199 KB can inflate to 200 MB): every zlib stream after a `stream` keyword is first inflated with a cap, chained layers included, 32 MB for the whole file (`imports/pdf/pdf-inflate-scan.ts`); then pdf.js runs in a child process of its own (`pdf-text.child.ts`, started by `pdf-child.ts`: no environment, 160 MB heap, first in line for the kernel's out-of-memory killer, and **no rights**, #1026: Node's `--permission` lets it read only its own file and `pdfjs-dist`, imported by the path the API gives; no write, child process, worker, addon or `process.binding`; `--disallow-code-generation-from-strings`), killed past 256 MB resident (looked at every 20 ms in `/proc`) or 15 s, which catches what the scan cannot see (another filter in front, encryption). One PDF at a time in the whole API, 8 waiting at most, then a 429. A PDF too heavy is a 400 « The PDF is too heavy to be read »; any later PDF route (document vault #789) goes through `readPdfText` too.
- **Layout** (`imports/parsers/cic-pdf.parser.ts`): one table per account the statement holds (« C/C … », « LIVRET … », each « N° … en euros »), its header « Date / Date valeur / Opération / Débit EUROS / Crédit EUROS » giving the columns on each page (pages are not aligned alike), an opening and a closing « SOLDE CREDITEUR|DEBITEUR AU dd/mm/yyyy ». A row starts with two dates; a line without dates just below it carries on its label. Amounts are `1.234,56` (dot for thousands), signed by their column, read into cents without a float. Footers, margin marks and the other blocks (other accounts' balances, overdraft, fees) are never rows.
- **Trust**: the running balance of each row is computed from the opening balance, and the rows must add up to the closing one, or the PDF is refused (`does not add up`): a misread statement is never imported. An unreadable row is listed in the preview like a CSV line (then the sum is not checked).
- **Which account**: the statement named by `statement` (its index from `POST /imports/identify`, #793), else the account chosen for the import: a PDF of several accounts gives the statement of its kind (a livret for a savings account, the current account otherwise), and refuses when it holds two of that kind.
- **Source** `cic_pdf` (migration `0084`). The PDF's labels are shorter than the CSV's (no reference at the end), so the same operations imported from the CSV and the PDF are **probable duplicates** (« Paiements notés », same day, amount and balance), never exact ones; re-importing the same PDF finds every row already imported.
- Specs on synthetic PDFs only (`imports/testing/cic-pdf-fixture.ts`, `make-pdf.ts`); never a real statement in the repo.

## Drop any PDF (#793)

« Ajouter un relevé » takes several files at once (CSV and PDF). `POST /api/imports/identify` (session only, writes nothing) reads each PDF on the server and says what it is:

- **`bank_statement`**: a CIC statement, one entry per account it holds, with the account it goes to. The account number printed after « N° » is matched by a **keyed hash** (`accounts.statement_number_hash`, HMAC-SHA-256 under a key derived from `DATA_ENCRYPTION_KEYS`, `imports/identify/statement-number.ts`), learnt on the commit of a PDF import into an account (and taken from any other account of the user). The number itself is never stored, logged or returned. A rotation cannot recompute the hash (nothing keeps the number), so a match is looked for under every key and the next import stores it under the current one. No hash: the only bank account of its kind with no number yet (`matchedBy: kind`, one statement of that kind in the file); the web then tries the name guess of `account-guess.ts` before it, and asks « Quel compte ? » when nothing names one.
- **`payslip`**: the payslip sheet opens with the PDF read (#792).
- **`unknown`** (another layout, a scan, a locked file): **never guessed**. `receipt` comes with it when a total is printed (#1640), never on what only a bank's statement says (« Ancien solde », « Relevé de compte », #1676). The card « Illisible pour Capi » keeps the three steps to go through Claude (the Capi connector) behind « Passer par Claude » and offers « Garder le PDF » (vault, kind `other`).

The files then open in turn, one preview each, under a strip of discs (done, current, waiting). A single CSV keeps the old path (format recognised, or mapped once).

A **payslip** PDF is not a bank import: it goes through « Salaire › Lire le PDF » (`POST /api/payslips/read`, #792), on the same text reader ([salary.md](salary.md#reading-the-payslip-pdf-792)).

## Standard cash format

For checking and savings accounts: what Claude writes, and what the owner can write by hand.

```csv
date;amount;label;balance
2026-10-01;-12.50;CARTE 01/10 BOULANGERIE FICTIVE;987.50
2026-10-03;2000.00;VIR SALAIRE EMPLOYEUR FICTIF;2987.50
```

| Column       | Also read as     | Required | Content                                                                                        |
| ------------ | ---------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `date`       |                  | yes      | Booking date, `YYYY-MM-DD` (or `dd/mm/yyyy`). A time after the date is ignored, never shifted. |
| `amount`     | `montant`        | yes      | Signed euros: negative = money out. `.` or `,` as decimal mark, at most 2 decimals.            |
| `label`      | `libelle`        | yes      | The operation's label as the bank prints it (it drives dedupe, merchant and categorization).   |
| `balance`    | `solde`          | no       | Running balance after the line, same layout as `amount`: enables the continuity check.         |
| `value_date` | `date de valeur` | no       | Value date.                                                                                    |

- **Encoding** UTF-8 (a BOM is fine; a file that is not valid UTF-8 is read as Windows-1252). **Separator** `;`, `,` or tab, detected on the header line; quote a field holding it (`"CAFE, FICTIF"`, `""` for a quote).
- Header names are matched without case, accents or `_` (`Value_Date` = `value date`), in any order. A column named twice (`label` and `libelle`) makes it not the standard format.
- **Amounts**: an optional `+` / `-`, digits, spaces only as thousands separator (`-1 234,56`), a currency mark (`€`, `EUR`) ignored. `1.234,56` or `1,234.56` are refused: the decimal mark would be ambiguous.
- **One line per operation as printed**, in the bank's order: two identical card payments on one day are two lines (the dedupe hash counts identical rows, so a re-import still matches).
- **Unknown columns** are listed in the preview (« colonnes ignorées »), never imported. **Invalid lines** (bad date or amount, missing label, too many fields, an unclosed quote) are listed with their line number and the reason, never imported unless typed in place in the preview ([imports.md](imports.md#the-preview-line-by-line-433)); the others go through.
- Rows from the standard format and from the CIC export of the same operations have the same dedupe hash: importing one after the other adds nothing.

## Standard investment format

For a brokerage account's or a life insurance's movements: a buy, a sale, cash in or out, income and costs. It is parsed and checked (`parseInvestmentCsv` in `imports/profiles/parse-with-profile.ts`, tested), and its import into an account comes with the movements store (#432): today a bank account refuses such a file (`This file holds investment movements`).

```csv
date;kind;isin;asset;quantity;price;fees;amount;label
2026-09-01;deposit;;;;;;500.00;Versement
2026-09-02;buy;ZZ00MSCIWD03;ETF Monde fictif;3;120.50;1.99;-363.49;
2026-09-15;dividend;ZZ00MSCIWD03;;;;;2.10;
```

| Column     | Also read as | Required                             | Content                                                                                                                                                                                 |
| ---------- | ------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`     |              | yes                                  | `YYYY-MM-DD` (or `dd/mm/yyyy`).                                                                                                                                                         |
| `kind`     |              | yes                                  | `buy`, `sell`, `deposit`, `withdrawal`, `dividend`, `interest`, `fee`, `tax` (or `achat`, `vente`, `versement`, `dépôt`, `retrait`, `dividende`, `intérêts`, `frais`, `impôt`, `taxe`). |
| `isin`     |              | buy, sell, dividend: this or `asset` | Checked (format and check digit).                                                                                                                                                       |
| `asset`    | `actif`      | see `isin`                           | Name or ticker, when there is no ISIN.                                                                                                                                                  |
| `quantity` | `quantite`   | buy, sell                            | Exact decimal > 0, kept as a string (`numeric`), never a float.                                                                                                                         |
| `price`    | `prix`       | no                                   | Exact unit price in euros.                                                                                                                                                              |
| `fees`     | `frais`      | no                                   | Euros; included in `amount`.                                                                                                                                                            |
| `amount`   | `montant`    | yes                                  | The cash effect, signed: negative for `buy`, `withdrawal`, `fee`, `tax`; positive for the others. A sign that contradicts the kind, or 0, is an invalid line.                           |
| `label`    | `libelle`    | no                                   | Free text.                                                                                                                                                                              |

An unknown `kind` is an **unrecognised line**: listed, never guessed. A profile for a broker's export can map its own kind values (`kind_values`, e.g. `coupon` → `interest`).

## Import profiles

How the files of one source are read (`import_profiles`, migration `0047`): the target (`cash`, or `investment` for #432), the header it recognises (names normalized: lower case, no accents), which header column is each field (`columns`), the date layout (`dd/mm/yyyy`, `yyyy-mm-dd`, `dd-mm-yyyy`, `dd.mm.yyyy`, `dd/mm/yy`, `mm/dd/yyyy`), the decimal mark (`,` or `.`; the other mark, spaces and `'` are then thousands separators in groups of three), the encoding (UTF-8 or Windows-1252) and the separator. A profile holds column names only, never a file's rows.

- **Recognised from the header**: a file whose header (trailing blank columns aside) equals a profile's, split with its separator and read with its encoding, is read with it. A header the app already reads without a profile (CIC, standard) cannot get one.
- **Database rules** (ADR 0005 R3): the settings among the known values; `import_profile_columns_valid` (only fields of the target, only columns of the header, each column once, the required fields: `date`, `label` and `amount` or both `debit` and `credit` for cash; `date`, `kind`, `amount` for investments); `kind_values` on investment profiles only, mapped to the standard kinds; one profile per header and separator; `imports.profile_id` only on `csv_profile` imports, set to null when the profile is deleted (the import stays, its history shows « Format enregistré »).
- **Debit / credit columns**: exactly one filled (a `0` counts as empty), a debit is money out whatever its written sign, a negative credit is refused, as for the CIC export.
- **Routes**: `GET /api/import-profiles` (also open to tokens), `POST /api/import-profiles/inspect` (multipart: the file's encoding, separator, header, first 5 lines, line count, the format it is already recognised as, and a guessed mapping; saves nothing), `POST /api/import-profiles`, `PUT /api/import-profiles/:id` (changes a cash profile's mapping with the same rules, from the preview's « Changer le format », #433), `DELETE /api/import-profiles/:id`, all four session only. `POST /api/imports/preview` takes an optional `profileId` (or `source`: `cic_csv`, `standard_csv`, `csv_profile`); without them the format is recognised. The preview answers its `source`, `profileId`, `profileName` and `preview.ignoredColumns`; a preview records the profile's `last_used_at`.
- **The Relevés page** (`components/import/`): an unrecognised file opens « Nouveau format de relevé » (`ProfileMappingForm`) in its step: the file's first 3 lines as a table, the format's name (the account's bank by default), Date, Libellé, Montant as « Une colonne » or « Débit et crédit », Solde and Date de valeur (optional), the date layout, the decimal mark and the encoding, all guessed from the file; « Enregistrer et prévisualiser » stays greyed out while a field is missing or a column is chosen twice, then saves the profile and opens the usual preview. « Formats enregistrés » lists the profiles in a half panel, each deletable after a confirmation. The preview names the format (« CSV CIC », « Format standard », the profile's name) and lists the ignored columns.
- **Privacy**: the inspection's sample goes back to the owner's session only; errors name columns and line numbers, never cells; nothing is logged.
