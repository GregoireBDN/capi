import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  classifyRows,
  computeDedupeHashes,
  type ExistingTransaction,
} from '#/imports/dedupe/dedupe'
import { normalizeLabel } from '#/common/labels/label'
import {
  CicCsvFormatError,
  parseCicCsv,
  parseFrenchAmountToCents,
  parseFrenchDate,
} from '#/imports/parsers/cic-csv.parser'
import { parseBnpCsv } from '#/imports/parsers/bnp-csv.parser'
import { parseLclCsv } from '#/imports/parsers/lcl-csv.parser'
import { parseTradeRepublicCsv } from '#/imports/parsers/trade-republic-csv.parser'
import type { ParseResult } from '#/imports/parsers/parsed-row'
import { detectFormat } from '#/imports/profiles/detect-format'
import {
  parseCashCsv,
  parseInvestmentCsv,
} from '#/imports/profiles/parse-with-profile'
import { CsvFormatError, readCsvTable } from '#/imports/profiles/read-table'
import { standardProfileFor } from '#/imports/profiles/standard-format'
import type { CsvProfile } from '#/imports/profiles/profile.types'
import {
  BNP_CSV,
  LBP_CSV,
  LCL_CSV,
  TRADE_REPUBLIC_CSV,
} from '#/imports/testing/bank-files-fixture'
import {
  cicCsv,
  cp1252,
  CIC_HEADER,
  frenchAmount,
} from '#/imports/testing/cic-csv-fixture'
import {
  anyBytes,
  anyText,
  bankLabel,
  calendarDate,
  cents,
  check,
  csvishText,
  FUZZ_TEST_TIMEOUT_MS,
  isCalendarDate,
  mutated,
  returnsOrRefuses,
} from './fuzz'

/**
 * Fuzzing of the bank CSV readers (#577): the CIC export, the standard
 * format and the saved profiles. Whatever the bytes, a parser returns rows
 * and issues or refuses the file with its own format error; every row it
 * returns holds integer cents and real calendar dates; and re-reading or
 * re-importing an overlapping export finds the same rows (no duplicate).
 */

const MARK = 'ZZFUZZMARK'

/** Invariants of every row and issue a bank reader returns. */
function expectSoundResult(
  result: ParseResult | undefined,
  { firstLine = 2 } = {},
): void {
  if (!result) return
  for (const row of result.rows) {
    expect(Number.isSafeInteger(row.amountCents)).toBe(true)
    expect(Object.is(row.amountCents, -0)).toBe(false)
    expect(isCalendarDate(row.bookingDate)).toBe(true)
    if (row.valueDate !== null) expect(isCalendarDate(row.valueDate)).toBe(true)
    if (row.balanceAfterCents !== null) {
      expect(Number.isSafeInteger(row.balanceAfterCents)).toBe(true)
    }
    expect(row.rawLabel).not.toMatch(/[\r\n]/)
    expect(row.rawLabel.trim()).not.toBe('')
    expect(Number.isInteger(row.lineNumber)).toBe(true)
    expect(row.lineNumber).toBeGreaterThanOrEqual(firstLine)
  }
  for (const issue of result.issues) {
    // Messages may reach logs and the UI: never a cell's text.
    expect(issue.message).not.toContain(MARK)
  }
}

/** Bank rows as an export lists them: sorted by date. */
const bankRows = fc
  .array(
    fc.record({ date: calendarDate, amountCents: cents, label: bankLabel }),
    { maxLength: 40 },
  )
  .map((rows) => [...rows].sort((a, b) => a.date.localeCompare(b.date)))

describe('fuzz: CIC CSV export (#577)', () => {
  it(
    'returns sound rows or refuses any bytes',
    () => {
      check(anyBytes(), (bytes) => {
        expectSoundResult(
          returnsOrRefuses(() => parseCicCsv(bytes), [CicCsvFormatError]),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'returns sound rows or refuses any text under a CIC header',
    () => {
      check(fc.array(anyText(120), { maxLength: 20 }), (lines) => {
        const bytes = Buffer.from(
          [CIC_HEADER, ...lines.map((l) => `${l};${MARK}`)].join('\r\n'),
          'latin1',
        )
        expectSoundResult(
          returnsOrRefuses(() => parseCicCsv(bytes), [CicCsvFormatError]),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads back exactly the rows it was given',
    () => {
      check(bankRows, (rows) => {
        const result = parseCicCsv(cicCsv(rows.map((r) => ({ ...r }))))
        expect(result.issues).toEqual([])
        expect(
          result.rows.map((r) => [r.bookingDate, r.amountCents, r.rawLabel]),
        ).toEqual(rows.map((r) => [r.date, r.amountCents, r.label]))
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'returns sound rows or refuses a damaged export',
    () => {
      const valid = cicCsv([
        { date: '2026-03-01', amountCents: -1234, label: 'ZZ CARTE TEST' },
        { date: '2026-03-02', amountCents: 150000, label: 'ZZ VIR SALAIRE' },
        {
          date: '2026-03-02',
          amountCents: -99,
          label: 'ZZ FRAIS',
          balanceCents: 1,
        },
      ])
      check(mutated(valid), (bytes) => {
        expectSoundResult(
          returnsOrRefuses(() => parseCicCsv(bytes), [CicCsvFormatError]),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'finds no new row when an overlapping export is imported again',
    () => {
      const scenario = bankRows.chain((rows) =>
        fc.record({
          rows: fc.constant(rows),
          from: fc.nat({ max: Math.max(0, rows.length - 1) }),
          to: fc.nat({ max: Math.max(0, rows.length - 1) }),
        }),
      )
      check(scenario, ({ rows, from, to }) => {
        if (rows.length === 0) return
        // Exports cover whole days: the window holds every row of its days.
        const [first, last] = [
          rows[Math.min(from, to)].date,
          rows[Math.max(from, to)].date,
        ]
        const window = rows.filter((r) => r.date >= first && r.date <= last)

        const stored = parseCicCsv(cicCsv(rows)).rows
        const storedHashes = computeDedupeHashes(stored)
        const again = parseCicCsv(cicCsv(window)).rows
        const againHashes = computeDedupeHashes(again)

        // Same file, same hashes; the window's hashes are all known.
        expect(computeDedupeHashes(parseCicCsv(cicCsv(rows)).rows)).toEqual(
          storedHashes,
        )
        expect(againHashes.every((h) => storedHashes.includes(h))).toBe(true)

        const existing: ExistingTransaction[] = stored.map((row, i) => ({
          id: `t${i}`,
          bookingDate: row.bookingDate,
          amountCents: row.amountCents,
          rawLabel: row.rawLabel,
          merchantKey: normalizeLabel(row.rawLabel, row.amountCents)
            .merchantKey,
          balanceAfterCents: row.balanceAfterCents,
          dedupeHash: storedHashes[i],
        }))
        const statuses = classifyRows(
          again.map((row) => ({
            ...row,
            merchantKey: normalizeLabel(row.rawLabel, row.amountCents)
              .merchantKey,
          })),
          againHashes,
          existing,
        )
        expect(statuses.every((s) => s.status === 'duplicate')).toBe(true)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'parses any French amount to the cents it was written from, and only those',
    () => {
      check(cents, (value) => {
        expect(parseFrenchAmountToCents(frenchAmount(value))).toBe(value)
      })
      check(anyText(40), (text) => {
        const parsed = returnsOrRefuses(
          () => parseFrenchAmountToCents(text),
          [Error],
        )
        if (parsed !== undefined) {
          expect(Number.isSafeInteger(parsed)).toBe(true)
          // Only digits, spaces, a sign and a comma make an amount.
          expect(text).toMatch(/^[\s+\-−\d,]+$/)
        }
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'parses a French date to the day it names, and refuses days that do not exist',
    () => {
      check(calendarDate, (date) => {
        const [y, m, d] = date.split('-')
        expect(parseFrenchDate(`${d}/${m}/${y}`)).toBe(date)
      })
      check(anyText(20), (text) => {
        const parsed = returnsOrRefuses(() => parseFrenchDate(text), [Error])
        if (parsed !== undefined) expect(isCalendarDate(parsed)).toBe(true)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})

describe("fuzz: the banks' own exports (#1653, #1654)", () => {
  const exports = [
    { name: 'BNP Paribas', file: Buffer.from(BNP_CSV), parse: parseBnpCsv },
    { name: 'LCL', file: Buffer.from(LCL_CSV), parse: parseLclCsv },
    {
      name: 'Trade Republic',
      file: TRADE_REPUBLIC_CSV,
      parse: parseTradeRepublicCsv,
    },
  ]

  it.each(exports)(
    'returns sound rows or refuses a damaged $name export',
    ({ file, parse }) => {
      check(fc.oneof(mutated(file), anyBytes()), (bytes) => {
        expectSoundResult(
          returnsOrRefuses(() => parse(bytes), [CsvFormatError]),
          { firstLine: 1 },
        )
        // Recognising a file never throws, whatever it holds.
        detectFormat(bytes, [])
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads or refuses a damaged file whose columns are below the account',
    () => {
      const profile: CsvProfile = {
        ...standardProfileFor(['date', 'label', 'amount'])!,
        columns: { date: 'Date', label: 'Libellé', amount: 'Montant(EUROS)' },
      }
      check(mutated(Buffer.from(LBP_CSV)), (bytes) => {
        expectSoundResult(
          returnsOrRefuses(
            () => parseCashCsv(bytes, profile),
            [CsvFormatError],
          ),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})

/** The standard formats as profiles, and one saved profile of each option. */
const STANDARD_CASH = standardProfileFor(['date', 'label', 'amount'])!
const STANDARD_INVESTMENT = standardProfileFor([
  'date',
  'kind',
  'isin',
  'asset',
  'quantity',
  'price',
  'fees',
  'amount',
  'label',
])!

const savedCashProfile: fc.Arbitrary<CsvProfile> = fc.record({
  target: fc.constant('cash' as const),
  encoding: fc.constantFrom('utf-8' as const, 'windows-1252' as const, null),
  delimiter: fc.constantFrom(';' as const, ',' as const, '\t' as const, null),
  decimalSeparator: fc.constantFrom(',' as const, '.' as const, null),
  dateFormat: fc.constantFrom(
    'yyyy-mm-dd' as const,
    'dd/mm/yyyy' as const,
    'dd-mm-yyyy' as const,
    'dd.mm.yyyy' as const,
    'dd/mm/yy' as const,
    'mm/dd/yyyy' as const,
    null,
  ),
  columns: fc.oneof(
    fc.constant({ date: 'a', label: 'b', amount: 'c' }),
    fc.constant({
      date: 'a',
      label: 'b',
      debit: 'c',
      credit: 'd',
      balance: 'e',
    }),
    fc.constant({ date: 'a', valueDate: 'b', label: 'c', amount: 'd' }),
  ),
}) as fc.Arbitrary<CsvProfile>

describe('fuzz: standard format and saved profiles (#577)', () => {
  it(
    'reads any bytes as the standard formats or refuses them',
    () => {
      check(anyBytes(), (bytes) => {
        expectSoundResult(
          returnsOrRefuses(
            () => parseCashCsv(bytes, STANDARD_CASH),
            [CsvFormatError],
          ),
        )
        const movements = returnsOrRefuses(
          () => parseInvestmentCsv(bytes, STANDARD_INVESTMENT),
          [CsvFormatError],
        )
        for (const row of movements?.rows ?? []) {
          expect(Number.isSafeInteger(row.amountCents)).toBe(true)
          expect(isCalendarDate(row.date)).toBe(true)
          if (row.quantity !== null)
            expect(row.quantity).toMatch(/^\d+(\.\d+)?$/)
        }
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads text under a standard header with any saved profile options, or refuses it',
    () => {
      const input = fc.record({
        profile: savedCashProfile,
        header: fc.constantFrom(
          'a;b;c;d;e',
          'a,b,c,d,e',
          'a\tb\tc\td\te',
          'date;label;amount',
        ),
        lines: fc.array(csvishText(80), { maxLength: 15 }),
      })
      check(input, ({ profile, header, lines }) => {
        const bytes = Buffer.from([header, ...lines].join('\n'), 'utf8')
        expectSoundResult(
          returnsOrRefuses(
            () => parseCashCsv(bytes, profile),
            [CsvFormatError],
          ),
        )
        expectSoundResult(
          returnsOrRefuses(
            () => parseCashCsv(bytes, STANDARD_CASH),
            [CsvFormatError],
          ),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads back the standard format it was given',
    () => {
      const input = fc.record({
        rows: bankRows,
        delimiter: fc.constantFrom(';', ',', '\t'),
        mark: fc.constantFrom('.', ','),
      })
      check(input, ({ rows, delimiter, mark }) => {
        const amount = (value: number) => {
          const abs = Math.abs(value)
          return `${value < 0 ? '-' : ''}${Math.floor(abs / 100)}${mark}${String(abs % 100).padStart(2, '0')}`
        }
        const quote = (text: string) => `"${text.replace(/"/g, '""')}"`
        const text = [
          ['date', 'label', 'amount'].join(delimiter),
          ...rows.map((r) =>
            [r.date, quote(r.label), quote(amount(r.amountCents))].join(
              delimiter,
            ),
          ),
        ].join('\r\n')
        const result = parseCashCsv(Buffer.from(text, 'utf8'), STANDARD_CASH)
        expect(result.issues).toEqual([])
        expect(
          result.rows.map((r) => [r.bookingDate, r.amountCents, r.rawLabel]),
        ).toEqual(rows.map((r) => [r.date, r.amountCents, r.label]))
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'detects a format or none for any bytes, and reads any table without crashing',
    () => {
      check(anyBytes(), (bytes) => {
        const format = detectFormat(bytes, [])
        expect(
          format === null ||
            ['cic_csv', 'standard_csv'].includes(format.source),
        ).toBe(true)
        returnsOrRefuses(
          () => readCsvTable(bytes, { encoding: null, delimiter: null }),
          [CsvFormatError],
        )
      })
      check(
        fc.array(
          fc.constantFrom(CIC_HEADER, 'date;label;amount', '', ';;;', '"a;b"'),
          { maxLength: 6 },
        ),
        (lines) => {
          detectFormat(cp1252(lines.join('\r\n')), [])
        },
      )
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})
