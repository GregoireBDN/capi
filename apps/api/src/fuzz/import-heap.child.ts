/**
 * Runs every CSV reader an import route runs, the way the route runs it
 * (line cap first), on worst-case files at the upload limit (#859). Forked
 * by `import-heap.fuzz.spec.ts` with a small heap: if a reader holds too
 * much of a file at once, this process dies of it, as the API did. Prints
 * one JSON line: the cases read and the cases refused. Synthetic data only.
 */
import { computeDedupeHashes } from '#/imports'
import { parseCryptoExport } from '#/crypto'
import { normalizeLabel } from '#/common/labels/label'
import { parseCicCsv, detectFormat } from '#/imports'
import { parseBnpCsv, parseLclCsv, parseTradeRepublicCsv } from '#/imports'
import { inspectCsv, parseCashCsv, standardProfileFor } from '#/imports'
import { exceedsLineCap, IMPORT_MAX_LINES } from '#/imports'
import { IMPORT_FILE_MAX_BYTES } from '#/imports'
import {
  BINANCE_FR_HEADER,
  LEDGER_LIVE_HEADER,
} from '#/crypto/imports/testing/crypto-fixtures'
import type { ParsedRow } from '#/imports'
import { CIC_HEADER, cicCsv } from '#/imports/testing/cic-csv-fixture'
import {
  LBP_HEAD,
  LCL_BALANCE,
  LCL_ROW,
  TRADE_REPUBLIC_HEADER,
} from '#/imports/testing/bank-files-fixture'
import { BIG_BODIES } from './big-bodies'

const SIZE = IMPORT_FILE_MAX_BYTES - 1024

/**
 * The files that took the API down (#859), read on every `pnpm test`; every
 * body with `--all` (the weekly fuzz run, ~20 s).
 */
const QUICK = new Set([
  'blank lines',
  'carriage returns',
  'separator lines',
  'a quote on every line',
  'many short rows',
])
const ALL = process.argv.includes('--all')

/** A refusal is an answer: only the process surviving matters here. */
function attempt(run: () => unknown): void {
  try {
    run()
  } catch {
    // refused
  }
}

/** What the bank preview does with the rows it read. */
function afterParse(rows: ParsedRow[]): void {
  computeDedupeHashes(rows)
  for (const row of rows) normalizeLabel(row.rawLabel, row.amountCents)
}

/** `POST /api/imports/preview`, detected or with an explicit source. */
function bankPreview(bytes: Buffer): void {
  attempt(() => {
    const detected = detectFormat(bytes, [])
    if (detected?.source === 'cic_csv') afterParse(parseCicCsv(bytes).rows)
    else if (detected && 'profile' in detected) {
      afterParse(parseCashCsv(bytes, detected.profile).rows)
    }
  })
  // The exports read without column names or by their own reader (#1653).
  for (const parse of [parseBnpCsv, parseLclCsv, parseTradeRepublicCsv]) {
    attempt(() => afterParse(parse(bytes).rows))
  }
  attempt(() => afterParse(parseCicCsv(bytes).rows))
  const standard = standardProfileFor(['date', 'label', 'amount'])!
  attempt(() => afterParse(parseCashCsv(bytes, standard).rows))
}

/** `POST /api/import-profiles/inspect`. */
function inspect(bytes: Buffer): void {
  attempt(() => inspectCsv(bytes))
  attempt(() => detectFormat(bytes, []))
}

/** `POST /api/accounts/:id/crypto-imports`. */
function cryptoPreview(bytes: Buffer): void {
  attempt(() => parseCryptoExport(bytes))
}

/** Each file is built when its turn comes: they are never all in memory. */
const files: [string, () => Buffer, (bytes: Buffer) => void][] = []
const latin1 = (text: string) => Buffer.from(text, 'latin1')
const utf8 = (text: string) => Buffer.from(text, 'utf8')
for (const [name, body] of Object.entries(BIG_BODIES)) {
  if (!ALL && !QUICK.has(name)) continue
  files.push(
    [
      `bank, CIC header, ${name}`,
      () => latin1(body(CIC_HEADER, SIZE)),
      bankPreview,
    ],
    [
      `bank, standard header, ${name}`,
      () => utf8(body('date;label;amount', SIZE)),
      bankPreview,
    ],
    [
      `bank, columns below the account's lines, ${name}`,
      () => utf8(body(LBP_HEAD, SIZE)),
      bankPreview,
    ],
    [
      `bank, no column names, ${name}`,
      () => utf8(`${LCL_BALANCE}\n${body(LCL_ROW, SIZE)}\n${LCL_BALANCE}`),
      bankPreview,
    ],
    [
      `Trade Republic, ${name}`,
      () => utf8(body(TRADE_REPUBLIC_HEADER, SIZE)),
      bankPreview,
    ],
    [`inspect, ${name}`, () => utf8(body('date;label;amount', SIZE)), inspect],
    [
      `Binance, ${name}`,
      () => utf8(body(BINANCE_FR_HEADER, SIZE)),
      cryptoPreview,
    ],
    [
      `Ledger Live, ${name}`,
      () => utf8(body(LEDGER_LIVE_HEADER, SIZE)),
      cryptoPreview,
    ],
  )
}
// A real-looking export just under the cap: read in full.
files.push([
  'bank, a CIC export at the line cap',
  () =>
    cicCsv(
      Array.from({ length: IMPORT_MAX_LINES - 1 }, (_, i) => ({
        date: `2026-${String((i % 12) + 1).padStart(2, '0')}-0${(i % 9) + 1}`,
        amountCents: -((i % 5000) + 1),
        label: `PAIEMENT CB 0103 ZZVILLE ZZ MAGASIN ${i % 700}`,
      })),
    ),
  bankPreview,
])

const read: string[] = []
const refused: string[] = []
for (const [name, build, route] of files) {
  const bytes = build()
  // The routes refuse a file over the line cap before any reader runs.
  if (exceedsLineCap(bytes)) {
    refused.push(name)
    // Readers looking for a header read the first lines only, whatever
    // the file's length: no cap needed for them.
    attempt(() => detectFormat(bytes, []))
    continue
  }
  route(bytes)
  read.push(name)
}
process.stdout.write(`${JSON.stringify({ read, refused })}\n`)
