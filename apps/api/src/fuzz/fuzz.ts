import fc from 'fast-check'

/**
 * Settings of the fuzz suites (#577): property-based tests (fast-check) on
 * every parser of untrusted input. `pnpm test` runs them on a short budget;
 * the weekly run (`pnpm --filter @capi/api fuzz`, `.github/workflows/fuzz.yml`)
 * sets `FUZZ_RUNS` much higher. A failure prints its seed and path: replay it
 * with `FUZZ_SEED=<seed> FUZZ_PATH=<path>`.
 *
 * Inputs are synthetic only (random bytes, made-up labels): never a real
 * export.
 */

/** Runs per property: 60 in CI, `FUZZ_RUNS` in the weekly run. */
export const FUZZ_RUNS = positive(process.env.FUZZ_RUNS) ?? 60

/** Runs of the properties that spawn a process per case (pdf.js). */
export const FUZZ_SLOW_RUNS = Math.max(3, Math.round(FUZZ_RUNS / 30))

/** Time one property may take before fast-check stops it (ms). */
const TIME_LIMIT_MS = positive(process.env.FUZZ_TIME_LIMIT_MS) ?? 20_000

/** vitest timeout of a fuzz test: the property's time limit and some slack. */
export const FUZZ_TEST_TIMEOUT_MS = TIME_LIMIT_MS + 30_000

export function fuzzParameters(
  runs: number = FUZZ_RUNS,
): fc.Parameters<unknown> {
  const seed = positive(process.env.FUZZ_SEED)
  return {
    numRuns: runs,
    interruptAfterTimeLimit: TIME_LIMIT_MS,
    // Hitting the time limit means fewer runs, not a failure.
    markInterruptAsFailure: false,
    ...(seed !== undefined ? { seed } : {}),
    ...(process.env.FUZZ_PATH ? { path: process.env.FUZZ_PATH } : {}),
  }
}

/** Asserts `property` over the run budget (sync properties). */
export function check<T>(
  arbitrary: fc.Arbitrary<T>,
  predicate: (value: T) => void,
  runs?: number,
): void {
  fc.assert(fc.property(arbitrary, predicate), fuzzParameters(runs))
}

/** Asserts `property` over the run budget (async properties). */
export async function checkAsync<T>(
  arbitrary: fc.Arbitrary<T>,
  predicate: (value: T) => Promise<void>,
  runs?: number,
): Promise<void> {
  await fc.assert(fc.asyncProperty(arbitrary, predicate), fuzzParameters(runs))
}

/**
 * Calls `parse`, which must either return or throw one of `allowed` (the
 * parser's own format error): any other throw (a TypeError, a RangeError…)
 * is a crash and fails the property.
 */
export function returnsOrRefuses<R>(
  parse: () => R,
  allowed: readonly (new (...args: never[]) => Error)[],
): R | undefined {
  try {
    return parse()
  } catch (error) {
    if (allowed.some((type) => error instanceof type)) return undefined
    throw error
  }
}

/** Milliseconds `run` takes (synchronous). */
export function timed(run: () => unknown): number {
  const start = performance.now()
  run()
  return performance.now() - start
}

// ---------------------------------------------------------------- inputs

/** Characters that matter to the CSV and amount readers, and some noise. */
const CSV_ALPHABET = [
  ';',
  ',',
  '\t',
  '"',
  '\n',
  '\r',
  ' ',
  ' ',
  ' ',
  '-',
  '+',
  '−',
  '.',
  '/',
  '€',
  '0',
  '1',
  '5',
  '9',
  'a',
  'Z',
  'é',
  '\u0000',
  '﻿',
  ' ',
  '𝟘',
]

/** Text made of CSV-significant characters (finds edge cases faster). */
export const csvishText = (maxLength = 400) =>
  fc
    .array(fc.constantFrom(...CSV_ALPHABET), { maxLength })
    .map((chars) => chars.join(''))

/** Any text: CSV-significant characters, full Unicode, or both. */
export const anyText = (maxLength = 400) =>
  fc.oneof(
    csvishText(maxLength),
    fc.string({ unit: 'binary', maxLength }),
    fc.string({ maxLength }),
  )

/** Raw bytes, as an upload would carry. */
export const anyBytes = (maxLength = 2_000) =>
  fc
    .uint8Array({ maxLength })
    .map((bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length))

/**
 * A valid file damaged at random: bytes inserted, deleted, flipped or
 * repeated, the way a truncated download or a hand edit breaks one.
 */
export function mutated(file: Buffer): fc.Arbitrary<Buffer> {
  const edit = fc.oneof(
    fc.record({
      kind: fc.constant('flip' as const),
      at: fc.nat(),
      byte: fc.integer({ min: 0, max: 255 }),
    }),
    fc.record({
      kind: fc.constant('delete' as const),
      at: fc.nat(),
      length: fc.integer({ min: 1, max: 40 }),
    }),
    fc.record({
      kind: fc.constant('insert' as const),
      at: fc.nat(),
      bytes: fc.uint8Array({ minLength: 1, maxLength: 40 }),
    }),
    fc.record({
      kind: fc.constant('repeat' as const),
      at: fc.nat(),
      length: fc.integer({ min: 1, max: 200 }),
      times: fc.integer({ min: 2, max: 20 }),
    }),
  )
  return fc.array(edit, { minLength: 1, maxLength: 8 }).map((edits) => {
    let bytes = Buffer.from(file)
    for (const e of edits) {
      const at = bytes.length === 0 ? 0 : e.at % bytes.length
      if (e.kind === 'flip' && bytes.length > 0) {
        bytes[at] = e.byte
      } else if (e.kind === 'delete') {
        bytes = Buffer.concat([
          bytes.subarray(0, at),
          bytes.subarray(at + e.length),
        ])
      } else if (e.kind === 'insert') {
        bytes = Buffer.concat([
          bytes.subarray(0, at),
          Buffer.from(e.bytes),
          bytes.subarray(at),
        ])
      } else if (e.kind === 'repeat') {
        const piece = bytes.subarray(at, at + e.length)
        bytes = Buffer.concat([
          bytes.subarray(0, at),
          ...Array<Buffer>(e.times).fill(piece),
          bytes.subarray(at),
        ])
      }
    }
    return bytes
  })
}

/** A real calendar date between 1900 and 2100, as `YYYY-MM-DD`. */
export const calendarDate = fc
  .date({
    min: new Date(Date.UTC(1900, 0, 1)),
    max: new Date(Date.UTC(2100, 11, 31)),
    noInvalidDate: true,
  })
  .map((date) => date.toISOString().slice(0, 10))

/** Signed cents a bank row can carry (up to ±10 billion euros). */
export const cents = fc.integer({ min: -1e12, max: 1e12 })

/** A bank-like label: letters, digits, spaces and punctuation, never blank. */
export const bankLabel = fc
  .array(
    fc.constantFrom(
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 *./-éèàç'.split(''),
    ),
    { minLength: 1, maxLength: 60 },
  )
  .map((chars) => `ZZ ${chars.join('')}`.replace(/\s+/g, ' ').trim())

/** `YYYY-MM-DD` that names a real day. */
export function isCalendarDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return false
  const date = new Date(`${text}T00:00:00Z`)
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
  )
}

function positive(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined
  const n = Number(value)
  return n > 0 ? n : undefined
}
