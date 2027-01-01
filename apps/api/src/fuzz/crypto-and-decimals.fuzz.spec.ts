import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  decimalFromJsonNumber,
  divideHalfEven,
  divideIntHalfEven,
  fitsNumeric,
  formatDecimal,
  JSON_NUMBER_MARK,
  normalizeDecimal,
  parseDecimal,
  quoteJsonNumbers,
  rescale,
  signedDecimalFromJsonNumber,
  valueInCents,
} from '#/common/decimal'
import type { CryptoParseResult } from '#/crypto/imports/crypto-import.types'
import {
  parseCryptoExport,
  UnsupportedCryptoExportError,
} from '#/crypto/imports/parsers/detect'
import {
  formatQuantity,
  parseMoneyCents,
  parseQuantity,
  quantityToCents,
} from '#/crypto/imports/quantity'
import {
  BITPANDA_HOLDER,
  BITPANDA_LINES,
  BITSTAMP_LINES,
  bitpandaCsv,
  bitstampCsv,
  CRYPTO_COM_LINES,
  cryptoComCsv,
  KRAKEN_LINES,
  krakenCsv,
  BINANCE_EARLY,
  BINANCE_EN_HEADER,
  BINANCE_FR_HEADER,
  binanceCsv,
  COINBASE_2025,
  COINBASE_HEADER,
  COINBASE_HOLDER,
  COINBASE_USER_ID,
  coinbaseCsv,
  LEDGER_LIVE_HEADER,
  LEDGER_LIVE_LINES,
  LEDGER_XPUB_PLACEHOLDER,
  ledgerLiveCsv,
} from '#/crypto/imports/testing/crypto-fixtures'
import {
  parseAmountToCents,
  parseDateWithFormat,
  parseExactDecimal,
} from '#/imports/profiles/values'
import {
  anyBytes,
  anyText,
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
 * Fuzzing of the crypto exports (every platform, Ledger Live) and of the
 * exact decimal and amount helpers (#577): no crash, no float anywhere (every
 * value is checked against a `bigint` reference), and nothing private from
 * the file (holder, user id, xpub, transaction hash) in what is returned.
 */

const QUANTITY = /^-?\d+(\.\d{1,18})?$/
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

function expectSoundMovements(result: CryptoParseResult | undefined): void {
  if (!result) return
  for (const movement of result.movements) {
    expect(movement.occurredAt).toMatch(INSTANT)
    expect(
      new Date(movement.occurredAt).toISOString().replace('.000Z', 'Z'),
    ).toBe(movement.occurredAt)
    expect(movement.quantity).toMatch(QUANTITY)
    expect(movement.asset).toMatch(/^[A-Z0-9][A-Z0-9._-]{0,19}$/)
    if (movement.eurCents !== null) {
      expect(Number.isSafeInteger(movement.eurCents)).toBe(true)
    }
    if (movement.txHashDigest)
      expect(movement.txHashDigest).toMatch(/^[0-9a-f]{64}$/)
  }
  const text = JSON.stringify(result)
  // A line one field short or long is never read shifted (#860).
  for (const secret of [
    COINBASE_HOLDER,
    COINBASE_USER_ID,
    BITPANDA_HOLDER,
    LEDGER_XPUB_PLACEHOLDER,
    ...LEDGER_LIVE_LINES.map((line) => line[6].slice(0, 40)).filter(Boolean),
  ]) {
    expect(text).not.toContain(secret)
  }
}

const exportFile = (text: string) => Buffer.from(text, 'utf8')

describe('fuzz: crypto exports (#577)', () => {
  it(
    'parses any bytes or refuses them as an unsupported export',
    () => {
      check(anyBytes(), (bytes) => {
        expectSoundMovements(
          returnsOrRefuses(
            () => parseCryptoExport(bytes),
            [UnsupportedCryptoExportError],
          ),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'parses any lines under each export header',
    () => {
      const input = fc.record({
        header: fc.constantFrom(
          BINANCE_FR_HEADER,
          BINANCE_EN_HEADER,
          `Transactions\nUser,${COINBASE_HOLDER},${COINBASE_USER_ID}\n${COINBASE_HEADER}`,
          LEDGER_LIVE_HEADER,
          krakenCsv([]),
          bitpandaCsv([]),
          cryptoComCsv([]),
          bitstampCsv([]),
        ),
        lines: fc.array(fc.oneof(csvishText(150), anyText(150)), {
          maxLength: 15,
        }),
      })
      check(input, ({ header, lines }) => {
        expectSoundMovements(
          returnsOrRefuses(
            () => parseCryptoExport(exportFile([header, ...lines].join('\n'))),
            [UnsupportedCryptoExportError],
          ),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'parses damaged exports of every platform or refuses them',
    () => {
      const files = [
        exportFile(binanceCsv(BINANCE_EARLY)),
        exportFile(coinbaseCsv(COINBASE_2025)),
        exportFile(ledgerLiveCsv(LEDGER_LIVE_LINES)),
        exportFile(krakenCsv(KRAKEN_LINES)),
        exportFile(bitpandaCsv(BITPANDA_LINES)),
        exportFile(cryptoComCsv(CRYPTO_COM_LINES)),
        exportFile(bitstampCsv(BITSTAMP_LINES)),
      ]
      check(fc.constantFrom(...files).chain(mutated), (bytes) => {
        expectSoundMovements(
          returnsOrRefuses(
            () => parseCryptoExport(bytes),
            [UnsupportedCryptoExportError],
          ),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it('keeps no xpub or raw hash from a Ledger Live line one field short or long (#860)', () => {
    const hash = 'ab'.repeat(32)
    const lines = [
      // One field short: the xpub falls in the account column.
      `2025-03-01T10:00:00.000Z,Confirmed,BTC,IN,0.01,0.00002,${hash},${LEDGER_XPUB_PLACEHOLDER},EUR,1,2`,
      // One field long (an unquoted decimal comma): the hash falls in it.
      `2025-03-02T10:00:00.000Z,Confirmed,BTC,IN,1,5,0.00002,${hash},Bitcoin 1,${LEDGER_XPUB_PLACEHOLDER},EUR,1,2`,
    ]
    const result = parseCryptoExport(
      exportFile([LEDGER_LIVE_HEADER, ...lines].join('\r\n')),
    )
    const text = JSON.stringify(result)
    expect(text).not.toContain(LEDGER_XPUB_PLACEHOLDER)
    expect(text).not.toContain(hash.slice(0, 40))
    expect(result.movements).toHaveLength(0)
    expect(result.issues).toEqual([
      { lineNumber: 2, message: 'Ligne incomplète' },
      { lineNumber: 3, message: 'Colonnes en trop' },
    ])
  })

  it('refuses an EUR amount beyond safe integer cents (#860)', () => {
    const header = COINBASE_HEADER
    const line =
      'cb1,2025-03-08 09:00:00 UTC,Buy,BTC,0.1,EUR,€1.00,€99999999999999999999999.00,€99999999999999999999999.00,€0.00,"x",,'
    const result = parseCryptoExport(
      exportFile(`Transactions\nUser,ZZ,0\n${header}\n${line}\n`),
    )
    expect(result.movements).toHaveLength(0)
    expect(result.issues).toEqual([
      { lineNumber: 4, message: 'Montant illisible' },
    ])
  })

  it(
    'reads a quantity back exactly as written, and nothing that is not one',
    () => {
      const units = fc.bigInt({ min: -(10n ** 38n) + 1n, max: 10n ** 38n - 1n })
      check(units, (value) => {
        expect(parseQuantity(formatQuantity(value))).toBe(value)
      })
      check(anyText(60), (text) => {
        const value = parseQuantity(text)
        if (value !== null) {
          expect(value < 10n ** 38n && value > -(10n ** 38n)).toBe(true)
          expect(parseQuantity(formatQuantity(value))).toBe(value)
        }
        const money = parseMoneyCents(text)
        if (money !== null) expect(Number.isSafeInteger(money)).toBe(true)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'rounds a quantity to cents half to even, like a bigint reference',
    () => {
      check(fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }), (value) => {
        const abs = value < 0n ? -value : value
        const unit = 10n ** 16n
        const q = abs / unit
        const r = abs % unit
        const rounded =
          2n * r > unit || (2n * r === unit && q % 2n === 1n) ? q + 1n : q
        expect(quantityToCents(value)).toBe(
          Number(value < 0n ? -rounded : rounded),
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})

/** A non-negative decimal string, with leading and trailing zeros at times. */
const decimalText = fc
  .record({
    integer: fc.stringMatching(/^\d{1,25}$/),
    fraction: fc.option(fc.stringMatching(/^\d{1,20}$/), { nil: undefined }),
  })
  .map(({ integer, fraction }) =>
    fraction === undefined ? integer : `${integer}.${fraction}`,
  )

describe('fuzz: exact decimals (#577)', () => {
  it(
    'keeps the exact value of any decimal through parse, format and rescale',
    () => {
      check(decimalText, (text) => {
        const parsed = parseDecimal(text)!
        expect(parsed).not.toBeNull()
        const canonical = formatDecimal(parsed)
        expect(normalizeDecimal(canonical)).toBe(canonical)
        expect(canonical).toMatch(/^(0|[1-9]\d*)(\.\d*[1-9])?$/)
        // Same value: compare at a common scale.
        const again = parseDecimal(canonical)!
        const scale = Math.max(parsed.scale, again.scale)
        expect(rescale(parsed, scale).digits).toBe(rescale(again, scale).digits)
      })
      check(anyText(40), (text) => {
        const parsed = parseDecimal(text)
        if (parsed) expect(text).toMatch(/^\d+(\.\d+)?$/)
        fitsNumeric(text, 20, 18)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'computes quantity × price in cents exactly, half to even',
    () => {
      check(fc.tuple(decimalText, decimalText), ([quantity, price]) => {
        const q = parseDecimal(quantity)!
        const p = parseDecimal(price)!
        const numerator = q.digits * p.digits * 100n
        const denominator = 10n ** BigInt(q.scale + p.scale)
        const floor = numerator / denominator
        const twice = (numerator % denominator) * 2n
        const expected =
          twice > denominator || (twice === denominator && floor % 2n === 1n)
            ? floor + 1n
            : floor
        expect(valueInCents(quantity, price)).toBe(expected)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'divides half to even on bigints and safe integers alike',
    () => {
      const pair = fc.tuple(
        fc.bigInt({ min: 0n, max: 10n ** 40n }),
        fc.bigInt({ min: 1n, max: 10n ** 20n }),
      )
      check(pair, ([n, d]) => {
        const q = divideHalfEven(n, d)
        // Within half a unit of the true quotient.
        expect(2n * (q * d - n) <= d && 2n * (n - q * d) <= d).toBe(true)
      })
      const ints = fc.tuple(
        fc.integer({
          min: -Number.MAX_SAFE_INTEGER,
          max: Number.MAX_SAFE_INTEGER,
        }),
        fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
      )
      check(ints, ([n, d]) => {
        const abs = BigInt(Math.abs(n))
        const expected = divideHalfEven(abs, BigInt(d))
        expect(divideIntHalfEven(n, d)).toBe(
          Number(n < 0 ? -expected : expected) || 0,
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads every number of a JSON text from its digits, never as a float',
    () => {
      check(fc.jsonValue(), (value) => {
        const json = JSON.stringify(value)
        const parsed: unknown = JSON.parse(quoteJsonNumbers(json))
        const walk = (original: unknown, quoted: unknown): void => {
          if (typeof original === 'number') {
            expect(typeof quoted).toBe('string')
            const literal = (quoted as string).slice(JSON_NUMBER_MARK.length)
            expect((quoted as string).startsWith(JSON_NUMBER_MARK)).toBe(true)
            // JSON has no -0: compare with ===, not Object.is.
            expect(Number(literal) === original).toBe(true)
            const exact = signedDecimalFromJsonNumber(literal)
            // An exponent past ±64 is refused rather than expanded.
            if (exact !== null) expect(Number(exact) === original).toBe(true)
          } else if (Array.isArray(original)) {
            original.forEach((item, i) => walk(item, (quoted as unknown[])[i]))
          } else if (original !== null && typeof original === 'object') {
            for (const key of Object.keys(original)) {
              walk(
                (original as Record<string, unknown>)[key],
                (quoted as Record<string, unknown>)[key],
              )
            }
          } else {
            expect(quoted).toEqual(original)
          }
        }
        walk(value, parsed)
      })
      check(anyText(40), (text) => {
        const exact = decimalFromJsonNumber(text)
        if (exact !== null) expect(exact).toMatch(/^\d+(\.\d+)?$/)
        quoteJsonNumbers(text)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})

describe('fuzz: profile cells (#577)', () => {
  it(
    'reads an amount written in any supported style back to its cents',
    () => {
      const style = fc.record({
        value: cents,
        separator: fc.constantFrom(',' as const, '.' as const, null),
        group: fc.constantFrom('', ' ', "'", 'other'),
        currency: fc.constantFrom('', ' €', 'EUR '),
      })
      check(style, ({ value, separator, group, currency }) => {
        const abs = Math.abs(value)
        const mark = separator ?? '.'
        const thousands =
          separator === null
            ? group === ''
              ? ''
              : ' '
            : group === 'other'
              ? mark === ','
                ? '.'
                : ','
              : group
        const units = String(Math.floor(abs / 100)).replace(
          /\B(?=(\d{3})+(?!\d))/g,
          thousands,
        )
        const text = `${value < 0 ? '-' : ''}${units}${mark}${String(abs % 100).padStart(2, '0')}`
        const written =
          currency === 'EUR ' ? `${currency}${text}` : `${text}${currency}`
        expect(parseAmountToCents(written, separator)).toBe(value)
      })
      check(
        fc.tuple(
          anyText(40),
          fc.constantFrom(',' as const, '.' as const, null),
        ),
        ([text, separator]) => {
          const parsed = returnsOrRefuses(
            () => parseAmountToCents(text, separator),
            [Error],
          )
          if (parsed !== undefined)
            expect(Number.isSafeInteger(parsed)).toBe(true)
          const exact = returnsOrRefuses(
            () => parseExactDecimal(text, separator),
            [Error],
          )
          if (exact !== undefined)
            expect(exact).toMatch(/^(0|[1-9]\d*)(\.\d*[1-9])?$/)
        },
      )
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads a date in every format to the day it names, and only real days',
    () => {
      check(calendarDate, (date) => {
        const [y, m, d] = date.split('-')
        expect(parseDateWithFormat(date, 'yyyy-mm-dd')).toBe(date)
        expect(
          parseDateWithFormat(`${date}T23:59:59+14:00`, 'yyyy-mm-dd'),
        ).toBe(date)
        expect(parseDateWithFormat(`${d}/${m}/${y}`, 'dd/mm/yyyy')).toBe(date)
        expect(parseDateWithFormat(`${d}-${m}-${y}`, 'dd-mm-yyyy')).toBe(date)
        expect(parseDateWithFormat(`${d}.${m}.${y}`, 'dd.mm.yyyy')).toBe(date)
        expect(parseDateWithFormat(`${m}/${d}/${y}`, 'mm/dd/yyyy')).toBe(date)
        expect(parseDateWithFormat(`${d}/${m}/${y}`, null)).toBe(date)
        if (y >= '2000' && y <= '2099') {
          expect(
            parseDateWithFormat(`${d}/${m}/${y.slice(2)}`, 'dd/mm/yy'),
          ).toBe(date)
        }
      })
      const formats = fc.constantFrom(
        'yyyy-mm-dd' as const,
        'dd/mm/yyyy' as const,
        'dd-mm-yyyy' as const,
        'dd.mm.yyyy' as const,
        'dd/mm/yy' as const,
        'mm/dd/yyyy' as const,
        null,
      )
      check(fc.tuple(anyText(30), formats), ([text, format]) => {
        const parsed = returnsOrRefuses(
          () => parseDateWithFormat(text, format),
          [Error],
        )
        if (parsed !== undefined) expect(isCalendarDate(parsed)).toBe(true)
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})
