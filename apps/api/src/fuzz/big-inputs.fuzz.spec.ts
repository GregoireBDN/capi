import { appendFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCryptoExport } from '#/imports/crypto/parsers/detect'
import { computeDedupeHashes } from '#/imports/dedupe/dedupe'
import {
  parseHistoryBalancesCsv,
  parseHistoryTransactionsCsv,
} from '#/imports/history/history-csv.parser'
import { normalizeLabel } from '#/imports/normalize/label'
import { parseCicCsv } from '#/imports/parsers/cic-csv.parser'
import { detectFormat } from '#/imports/profiles/detect-format'
import { parseCashCsv } from '#/imports/profiles/parse-with-profile'
import { standardProfileFor } from '#/imports/profiles/standard-format'
import { parseAmountToCents } from '#/imports/profiles/values'
import { IMPORT_FILE_MAX_BYTES } from '#/imports/upload/multipart'
import {
  BINANCE_FR_HEADER,
  LEDGER_LIVE_HEADER,
} from '#/imports/crypto/testing/crypto-fixtures'
import { CIC_HEADER, cicCsv } from '#/imports/testing/cic-csv-fixture'
import { timed } from './fuzz'

/**
 * Worst-case inputs at the upload limit (#577): every reader of an import
 * runs in the API's one thread, so a reader that turns 5 MB into minutes of
 * work (a quadratic loop, a backtracking regular expression) stops the API
 * for every user. Each case must finish well under `BUDGET_MS` on a CI
 * runner; the measured times are in the audit report (§ 14).
 */

/** Generous: a laptop reads these in a few hundred ms. */
const BUDGET_MS = Number(process.env.FUZZ_BIG_BUDGET_MS ?? 15_000)
/** The upload limit in the weekly run (`FUZZ_BIG`); 512 KB in `pnpm test`. */
const SIZE = (process.env.FUZZ_BIG ? IMPORT_FILE_MAX_BYTES : 512 * 1024) - 1024

/** `unit` repeated up to the upload limit, after `head`. */
function fill(head: string, unit: string): string {
  return head + unit.repeat(Math.floor((SIZE - head.length) / unit.length))
}

const latin1 = (text: string) => Buffer.from(text, 'latin1')
const utf8 = (text: string) => Buffer.from(text, 'utf8')

const STANDARD = standardProfileFor(['date', 'label', 'amount'])!

/** Adversarial bodies under a header: separators, quotes, blank lines… */
const BODIES: Record<string, (header: string) => string> = {
  'one line of separators': (h) => fill(`${h}\n`, ';'),
  'one line of commas': (h) => fill(`${h}\n`, ','),
  'quotes only': (h) => fill(`${h}\n`, '"'),
  'an open quote, then text': (h) => fill(`${h}\n"`, 'a;b,'),
  'a quote on every line': (h) => fill(`${h}\n`, '"a;\n'),
  'escaped quotes': (h) => fill(`${h}\n"`, '""'),
  'blank lines': (h) => fill(`${h}\n`, '\n'),
  'carriage returns': (h) => fill(`${h}\n`, '\r'),
  'separator lines': (h) => fill(`${h}\n`, ';;;;;\r\n'),
  'one huge label': (h) => fill(`${h}\n01/03/2026;01/03/2026;-1,00;;`, 'A'),
  'grouped digits that never end well': (h) =>
    fill(`${h}\n01/03/2026;;`, '1 234 ') + 'x;;Z;',
  digits: (h) => fill(`${h}\n01/03/2026;;`, '9') + ';;Z;',
  'many short rows': (h) =>
    fill(`${h}\n`, '01/03/2026;01/03/2026;-1,00;;ZZ;\r\n'),
  'many columns': (h) => fill(`${h}\n`, 'x;'),
  'nul bytes': (h) => fill(`${h}\n`, '\u0000'),
}

const CIC_ROWS = cicCsv(
  Array.from({ length: Math.floor(SIZE / 80) }, (_, i) => ({
    date: `2026-${String((i % 12) + 1).padStart(2, '0')}-0${(i % 9) + 1}`,
    amountCents: -((i % 5000) + 1),
    label: 'PAIEMENT CB 0103 ZZVILLE ZZ MAGASIN',
  })),
)

function expectFast(name: string, run: () => unknown): void {
  let ms = 0
  try {
    ms = timed(run)
  } catch {
    // Refusing is fine; only the time matters here.
  }
  if (process.env.FUZZ_REPORT)
    appendFileSync(process.env.FUZZ_REPORT, `${name}: ${Math.round(ms)} ms\n`)
  expect(ms, name).toBeLessThan(BUDGET_MS)
}

/** Runs a reader, keeping only how long it took (a refusal is an answer). */
function swallow(run: () => unknown): () => void {
  return () => {
    try {
      run()
    } catch {
      // ignored
    }
  }
}

describe('fuzz: worst-case inputs at the upload limit (#577)', () => {
  for (const [name, body] of Object.entries(BODIES)) {
    it(
      `reads « ${name} » in time with every bank and crypto reader`,
      () => {
        const cic = latin1(body(CIC_HEADER))
        const standard = utf8(body('date;label;amount'))
        expectFast(
          `CIC CSV, ${name}`,
          swallow(() => parseCicCsv(cic)),
        )
        expectFast(
          `detect format, ${name}`,
          swallow(() => detectFormat(cic, [])),
        )
        expectFast(
          `standard CSV, ${name}`,
          swallow(() => parseCashCsv(standard, STANDARD)),
        )
        expectFast(
          `Binance, ${name}`,
          swallow(() => parseCryptoExport(utf8(body(BINANCE_FR_HEADER)))),
        )
        expectFast(
          `Ledger Live, ${name}`,
          swallow(() => parseCryptoExport(utf8(body(LEDGER_LIVE_HEADER)))),
        )
        expectFast(
          `spreadsheet history, ${name}`,
          swallow(() =>
            parseHistoryTransactionsCsv(
              body(
                'Date,Mois,Compte,Libellé,Montant (€),Catégorie,Groupe,Relevé,Ponctuel',
              ),
            ),
          ),
        )
        expectFast(
          `spreadsheet balances, ${name}`,
          swallow(() => parseHistoryBalancesCsv(body('Mois,Courant'))),
        )
      },
      BUDGET_MS * 8,
    )
  }

  it(
    'reads, hashes and normalizes a full-size CIC export in time',
    () => {
      expect(CIC_ROWS.length).toBeLessThanOrEqual(IMPORT_FILE_MAX_BYTES)
      let rows: ReturnType<typeof parseCicCsv>['rows'] = []
      expectFast('CIC CSV, full-size export', () => {
        rows = parseCicCsv(CIC_ROWS).rows
      })
      expect(rows.length).toBeGreaterThan(SIZE / 100)
      expectFast('dedupe hashes, full-size export', () =>
        computeDedupeHashes(rows),
      )
      expectFast('label normalization, full-size export', () => {
        for (const row of rows) normalizeLabel(row.rawLabel, row.amountCents)
      })
    },
    BUDGET_MS * 4,
  )

  it(
    'normalizes and parses huge single cells in time',
    () => {
      const cells = [
        'PAIEMENT CB 0103 '.repeat(20_000),
        'VIR SEPA '.repeat(50_000),
        `${'A'.repeat(500_000)}.COM`,
        `${'WWW.'.repeat(100_000)}X.FR`,
        `${'1 '.repeat(200_000)}x`,
        `${'- '.repeat(200_000)}1`,
      ]
      for (const [i, cell] of cells.entries()) {
        expectFast(`label ${i}`, () => normalizeLabel(cell, -100))
        expectFast(
          `amount ${i}`,
          swallow(() => parseAmountToCents(cell, ',')),
        )
        expectFast(
          `amount (standard) ${i}`,
          swallow(() => parseAmountToCents(cell, null)),
        )
      }
    },
    BUDGET_MS * 20,
  )
})
