---
name: capi-import
description: How to add or fix a file format Capi imports (bank CSV or PDF, import profile, broker or crypto export, payslip) without duplicates or silent losses. Use when a change touches apps/api/src/imports, a parser, the dedupe hash, the preview or a fixture.
paths:
  - apps/api/src/imports/**
  - apps/api/src/payslips/**
  - apps/api/src/crypto/imports/**
---

# A file format on Capi

Rules: [`CLAUDE.md`](../../../CLAUDE.md) › Imports, Money and dates, Crypto and Privacy; details in [`docs/domain/imports.md`](../../../docs/domain/imports.md), [`docs/domain/import-formats.md`](../../../docs/domain/import-formats.md) and, for coins, [`docs/domain/crypto-imports.md`](../../../docs/domain/crypto-imports.md). This is the method.

## 1. Start from a synthetic file

- Never the owner's file in the repository, a test, an issue or a log. Rebuild its **shape** by hand: same header, separator, encoding, date and decimal layout, line endings, and invented labels and amounts. Bank files go under `apps/api/src/imports/parsers/fixtures/` (or a builder in `imports/testing/`), coins in `crypto/imports/testing/crypto-fixtures.ts`.
- Add the lines that broke or may break: a blank line, a quoted `;`, a debit and a credit on one line, a 29 February, a header with a BOM, a total or footer line, two identical rows on the same day.

## 2. Read it into the common row

- One reader per format, an adapter of the `FileReader` port (`common/files/file-reader.ts`: `format`, `accepts` from the header or first page, `read`), registered by its own domain: bank formats in `imports/readers/bank-readers.ts` (order: saved import profile, CIC CSV, standard format, CIC PDF; ADR 0007), coins in `crypto/imports/parsers/detect.ts`, a document another domain reads (the payslip) in `DocumentReaders` from its module's `onModuleInit` (#974). It yields the same `ParsedRow` (`parsers/parsed-row.ts`) or the crypto movement type, so dedupe, continuity and the preview stay unchanged.
- Give the new format a sample in its registry's contract spec (`imports/testing/file-reader-contract.ts`): the spec fails until every registered format has one.
- Amounts from text straight to integer cents, never `parseFloat`; coin quantities and prices as exact decimal strings (`common/decimal.ts`). Dates stay calendar dates, never through a time zone.
- Decode explicitly (`parsers/windows-1252.ts` for CIC); detect from the header only, read once.
- Unknown columns go to `ignoredColumns`, bad lines to `issues`: listed in the preview, never dropped or imported silently.
- Size limits hold for every new reader: 5 MB and 20 000 lines (`upload/line-cap.ts`, #859); a PDF goes through `pdf/` (child process, inflate scan, #820).

## 3. Dedupe

- The hash (`dedupe/dedupe.ts`) is date, amount, normalised label and the **occurrence index** among identical rows; keyed by the user's key once labels are sealed (#747). The balance is never in it.
- Re-importing the same file and an overlapping one creates nothing: test both.
- Rows from another source are only shown as probable duplicates, never dropped. For coins, an imported and an observed movement never both count, and a hash is stored only as SHA-256.

## 4. Tests (required)

- Parser spec on the fixture: every column, every edge line, the `issues` list.
- Service or HTTP spec: preview → commit → same file again → 0 new rows; two identical rows kept.
- Logs and errors carry counts and line numbers only, never a label or an amount.
- A new format is listed in `docs/domain/import-formats.md` (and in the « Capi » Skill's `references/import-releve.md` or `crypto.md` when Claude converts it through the MCP).
