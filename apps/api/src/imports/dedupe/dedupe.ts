import { createHash, createHmac } from 'node:crypto'
import { absoluteDaysBetween, toEpochDay } from '#/common/calendar'
import type { ImportSource } from '#/database/schema/domain-enums'
import {
  foldAccents,
  significantTokens,
  tokenOverlap,
} from '#/common/labels/label-similarity'

/**
 * Deduplication of imported rows against the transactions already stored for
 * the same account. Pure functions only: no I/O, no Nest, no logging (labels
 * and amounts are private data).
 *
 * ## Exact duplicates: the dedupe hash
 *
 * `transactions.dedupe_hash` is `UNIQUE (account_id, dedupe_hash)`, so the
 * hash is the identity of a row *within one account* (the account is not part
 * of the hash: the constraint scopes it). It is
 *
 *     sha256("dedupe:v1" | bookingDate | amountCents | hashLabel | occurrence)
 *
 * - `hashLabel` is the raw label uppercased, accents and ligatures folded,
 *   whitespace collapsed and trimmed. Nothing else is dropped: CIC card
 *   references are stable from one export to the next and help tell rows
 *   apart.
 * - `occurrence` is the 0-based index of the row among the rows of the same
 *   input that share its (bookingDate, amountCents, hashLabel), in input
 *   order. Two genuinely identical card payments on the same day therefore get
 *   distinct hashes (occurrences 0 and 1) and are both kept, and re-importing
 *   the same file, or any file covering that whole day, yields the same two
 *   hashes again, so both are recognized as duplicates. Since identical rows
 *   are interchangeable, the hashes do not depend on the file order (ascending
 *   or descending) nor on the rows of other days.
 * - The running balance is deliberately **not** hashed: sources without a
 *   running balance (the spreadsheet history import, #13) must be able to use
 *   the same function. The balance still serves the continuity check
 *   (`continuity.ts`) and ranks probable duplicates below.
 * - Changing anything in this recipe changes every hash and breaks
 *   idempotency with already imported rows: bump the `v1` prefix and plan a
 *   migration instead of editing it in place.
 *
 * ### Under the user's key (#747, ADR 0011 B3)
 *
 * Once a user's labels are under their data key (`user_keys.text_encrypted_at`,
 * #746), a plain SHA-256 of the label would let whoever holds a dump test
 * guesses of it. Their hashes are then keyed:
 *
 *     "k:" + hex(HMAC-SHA256(dedupeKey, "dedupe:v2" | same fields))[0..62]
 *
 * with `dedupeKey` derived from the data key (`dedupeKeyOf`), the same fields
 * and occurrences as above: identical rows still match and re-imports stay
 * idempotent. The sweep that moves a user (`database/text-sweep.ts`) makes
 * their stored `v1` hashes again under the key with the same occurrences
 * (`rekeyDedupeHashes`), and from then on the database refuses an unkeyed
 * hash for them (`refuse_unkeyed_dedupe_hash`).
 *
 * Limit: a file whose first or last day is cut in the middle of the day can
 * contain fewer occurrences of an identical group than the full day has.
 * Bank exports cover whole days, so this is accepted.
 *
 * ## Probable duplicates: cross-source overlap
 *
 * Rows of different sources for the same days (history import vs CSV) have
 * differently formatted labels, so their hashes never match. Rows that are not
 * exact duplicates are compared with the existing transactions that no row
 * matched by hash: same amount, booking dates at most `dateToleranceDays`
 * apart (0 by default, i.e. the same day) and similar labels (same
 * `merchantKey`, or enough shared significant label tokens, see
 * `significantTokens` of `label-similarity.ts`). A match is reported as a `conflict` with the existing
 * transaction id, for the preview (#10) to let the user decide: conflicts are
 * never dropped automatically.
 *
 * ### A bank read against a file (#1521)
 *
 * A provider words its labels differently from the bank's export, while its
 * operation date is the export's (ADR 0014). So between a bank read and a
 * file, in either order, the same amount on the same day is a `conflict`
 * whatever the labels (`isBankReadAgainstFile`); they only choose between
 * candidates. Both sides must name their source: the history import does not.
 *
 * Matching is one-to-one: an existing transaction is the duplicate or the
 * conflict of at most one incoming row. Candidate pairs are assigned greedily,
 * best first (closest dates, then equal running balances, then label
 * similarity, then file order; between a bank read and a file the labels come
 * before the balances), so two identical incoming rows pair with two
 * distinct existing transactions, and an extra identical row stays `new`.
 */

// --- Hashes -----------------------------------------------------------------

export interface DedupeInput {
  /** `YYYY-MM-DD` booking date. */
  bookingDate: string
  /** Signed integer cents. */
  amountCents: number
  rawLabel: string
}

/** Version prefix of the hash recipe. See the header comment before changing it. */
const HASH_VERSION = 'dedupe:v1'
/** Version prefix of the keyed recipe (#747). */
const KEYED_HASH_VERSION = 'dedupe:v2'
/** Prefix of a keyed hash as stored: 2 + 62 hex characters fit `varchar(64)`. */
export const KEYED_HASH_PREFIX = 'k:'

/** Whether a stored hash is keyed (#747). */
export const isKeyedDedupeHash = (hash: string) =>
  hash.startsWith(KEYED_HASH_PREFIX)

/**
 * Label as hashed: uppercase, accents and ligatures folded, whitespace
 * collapsed, trimmed. Never contains a newline, the hash field separator.
 */
export function normalizeLabelForHash(rawLabel: string): string {
  return foldAccents(rawLabel).toUpperCase().replace(/\s+/g, ' ').trim()
}

/**
 * The identity of a row without its occurrence: date, amount and normalized
 * label. Rows with the same group key are interchangeable.
 *
 * @throws {RangeError} on an invalid date or a non-integer amount.
 */
function dedupeGroupKey(row: DedupeInput): string {
  toEpochDay(row.bookingDate) // validates the date
  if (!Number.isSafeInteger(row.amountCents)) {
    throw new RangeError('Expected an integer amount in cents')
  }
  return [
    row.bookingDate,
    String(row.amountCents),
    normalizeLabelForHash(row.rawLabel),
  ].join('\n')
}

/**
 * The hash of the `occurrence`-th row of a group: SHA-256 hex (`dedupe:v1`)
 * without a key, `k:` + keyed HMAC (`dedupe:v2`, #747) with one.
 */
function dedupeHashOf(
  groupKey: string,
  occurrence: number,
  key: Buffer | null = null,
): string {
  if (!key) {
    return createHash('sha256')
      .update(`${HASH_VERSION}\n${groupKey}\n${occurrence}`, 'utf8')
      .digest('hex')
  }
  const mac = createHmac('sha256', key)
    .update(`${KEYED_HASH_VERSION}\n${groupKey}\n${occurrence}`, 'utf8')
    .digest('hex')
  return `${KEYED_HASH_PREFIX}${mac.slice(0, 64 - KEYED_HASH_PREFIX.length)}`
}

/**
 * One hash per row, in input order. Identical rows (same date, amount and
 * normalized label) are told apart by their occurrence index. `key`: the
 * user's dedupe key once their labels are under it (`currentDedupeKey`).
 *
 * @throws {RangeError} on an invalid date or a non-integer amount.
 */
export function computeDedupeHashes(
  rows: DedupeInput[],
  key: Buffer | null = null,
): string[] {
  const occurrences = new Map<string, number>()
  return rows.map((row) => {
    const groupKey = dedupeGroupKey(row)
    const occurrence = occurrences.get(groupKey) ?? 0
    occurrences.set(groupKey, occurrence + 1)
    return dedupeHashOf(groupKey, occurrence, key)
  })
}

/** A stored row whose hash is made again under the key. */
export interface StoredHash extends DedupeInput {
  id: string
  accountId: string
  dedupeHash: string
}

/**
 * The keyed hash of every stored row with an unkeyed one (#747), keeping
 * the occurrence each had: a row's `v1` hash is recognized by recomputing
 * its group's `v1` hashes, so a later file holding the same rows finds them
 * again. A row whose hash is no occurrence of its group (its label was
 * changed) takes the first occurrence its group does not use yet. Pure.
 * Keyed rows given are left as they are.
 */
export function rekeyDedupeHashes(
  rows: StoredHash[],
  key: Buffer,
): Map<string, string> {
  const groups = new Map<string, StoredHash[]>()
  for (const row of rows) {
    if (isKeyedDedupeHash(row.dedupeHash)) continue
    const id = `${row.accountId}\n${dedupeGroupKey(row)}`
    const group = groups.get(id)
    if (group) group.push(row)
    else groups.set(id, [row])
  }
  const result = new Map<string, string>()
  for (const [id, group] of groups) {
    const groupKey = id.slice(id.indexOf('\n') + 1)
    const taken = new Set<number>()
    const isFree = (occurrence: number) => !taken.has(occurrence)
    const unmatched: StoredHash[] = []
    const byHash = new Map<string, number>()
    for (let occurrence = 0; occurrence < group.length * 2 + 8; occurrence++) {
      byHash.set(dedupeHashOf(groupKey, occurrence), occurrence)
    }
    for (const row of group) {
      const occurrence = byHash.get(row.dedupeHash)
      if (occurrence === undefined || !isFree(occurrence)) {
        unmatched.push(row)
        continue
      }
      taken.add(occurrence)
      result.set(row.id, dedupeHashOf(groupKey, occurrence, key))
    }
    let next = 0
    for (const row of unmatched) {
      while (!isFree(next)) next++
      taken.add(next)
      result.set(row.id, dedupeHashOf(groupKey, next, key))
    }
  }
  return result
}

// --- Classification ---------------------------------------------------------

export interface ExistingTransaction {
  id: string
  bookingDate: string
  amountCents: number
  rawLabel: string
  /** `normalizeLabel(rawLabel, amountCents).merchantKey`. */
  merchantKey: string | null
  balanceAfterCents: number | null
  dedupeHash: string
  /** The source of the import that brought it; absent when it is not known. */
  source?: ImportSource | null
}

export type RowStatus =
  | { status: 'new' }
  | { status: 'duplicate'; existingId: string }
  | { status: 'conflict'; existingId: string; reason: string }

export interface ClassifyOptions {
  /** Max booking-date distance of a probable duplicate. Defaults to 0. */
  dateToleranceDays?: number
  /**
   * Where the incoming rows come from. Given, a bank read and a file match
   * by day and amount first (#1521).
   */
  source?: ImportSource
}

/**
 * Whether the two sources are a bank read and a file, in either order: the
 * pairs that the same day and amount are enough to match (#1521).
 */
export function isBankReadAgainstFile(
  incoming: ImportSource | null | undefined,
  stored: ImportSource | null | undefined,
): boolean {
  if (!incoming || !stored) return false
  return (incoming === 'bank_connection') !== (stored === 'bank_connection')
}

export type ClassifyRow = DedupeInput & {
  merchantKey: string | null
  /** Optional: equal balances rank a probable duplicate first. */
  balanceAfterCents?: number | null
}

export const DEFAULT_DATE_TOLERANCE_DAYS = 0

/** Minimum `significantTokens` of a probable duplicate. */
const LABEL_SIMILARITY_THRESHOLD = 0.6

/**
 * Status of every incoming row, in input order: `duplicate` when its hash is
 * already stored, `conflict` when it probably is the same transaction as an
 * existing one from another source, `new` otherwise.
 *
 * `existing` must hold the transactions of the same account around the rows'
 * dates (see `loadExistingForRange`).
 */
export function classifyRows(
  rows: ClassifyRow[],
  hashes: string[],
  existing: ExistingTransaction[],
  options: ClassifyOptions = {},
): RowStatus[] {
  if (hashes.length !== rows.length) {
    throw new RangeError('Expected one hash per row')
  }
  const tolerance = options.dateToleranceDays ?? DEFAULT_DATE_TOLERANCE_DAYS
  if (!Number.isInteger(tolerance) || tolerance < 0) {
    throw new RangeError('dateToleranceDays must be a non-negative integer')
  }

  const statuses: (RowStatus | null)[] = rows.map(() => null)
  const used = new Set<number>()

  // 1. Exact duplicates.
  const byHash = new Map<string, number>()
  existing.forEach((tx, j) => {
    if (!byHash.has(tx.dedupeHash)) byHash.set(tx.dedupeHash, j)
  })
  hashes.forEach((hash, i) => {
    const j = byHash.get(hash)
    if (j === undefined || used.has(j)) return
    used.add(j)
    statuses[i] = { status: 'duplicate', existingId: existing[j].id }
  })

  // 2. Probable duplicates among the rest, best pairs first.
  const candidates = probableCandidates(rows, existing, {
    tolerance,
    source: options.source,
    taken: (i, j) => statuses[i] !== null || used.has(j),
  })

  candidates.sort(
    (a, b) =>
      a.dayDiff - b.dayDiff ||
      balanceFirst(b) - balanceFirst(a) ||
      b.similarity - a.similarity ||
      Number(b.sameBalance) - Number(a.sameBalance) ||
      a.i - b.i ||
      compareExisting(existing[a.j], existing[b.j]),
  )
  for (const c of candidates) {
    if (statuses[c.i] || used.has(c.j)) continue
    used.add(c.j)
    statuses[c.i] = {
      status: 'conflict',
      existingId: existing[c.j].id,
      reason: conflictReason(c),
    }
  }

  return statuses.map((s) => s ?? { status: 'new' })
}

interface CandidateSearch {
  tolerance: number
  source: ImportSource | undefined
  /** Whether row `i` or stored transaction `j` is an exact duplicate already. */
  taken: (i: number, j: number) => boolean
}

/**
 * Every pair of an incoming row and a stored transaction that may be the
 * same operation: the same amount, close enough days, and similar labels or,
 * between a bank read and a file, the same day alone (#1521).
 */
function probableCandidates(
  rows: ClassifyRow[],
  existing: ExistingTransaction[],
  { tolerance, source, taken }: CandidateSearch,
): Candidate[] {
  const existingTokens = existing.map((tx) => significantTokens(tx.rawLabel))
  const candidates: Candidate[] = []
  rows.forEach((row, i) => {
    const rowTokens = significantTokens(row.rawLabel)
    existing.forEach((tx, j) => {
      if (taken(i, j) || tx.amountCents !== row.amountCents) return
      const dayDiff = absoluteDaysBetween(row.bookingDate, tx.bookingDate)
      if (dayDiff > tolerance) return
      const sameMerchant =
        row.merchantKey !== null && row.merchantKey === tx.merchantKey
      const similarity = sameMerchant
        ? 1
        : tokenOverlap(rowTokens, existingTokens[j])
      const similarLabel = similarity >= LABEL_SIMILARITY_THRESHOLD
      const acrossFeeds =
        dayDiff === 0 && isBankReadAgainstFile(source, tx.source)
      if (!similarLabel && !acrossFeeds) return
      const sameBalance =
        row.balanceAfterCents != null &&
        row.balanceAfterCents === tx.balanceAfterCents
      candidates.push({
        i,
        j,
        dayDiff,
        sameMerchant,
        similarity,
        similarLabel,
        sameBalance,
        acrossFeeds,
      })
    })
  })
  return candidates
}

interface Candidate {
  i: number
  j: number
  dayDiff: number
  sameMerchant: boolean
  similarity: number
  /** Whether the labels alone would have made it a probable duplicate. */
  similarLabel: boolean
  sameBalance: boolean
  /** A bank read against a file on the same day (#1521). */
  acrossFeeds: boolean
}

/**
 * Equal balances rank before the labels, except between a bank read and a
 * file, where the labels choose first (#1521).
 */
function balanceFirst(c: Candidate): number {
  return c.sameBalance && !c.acrossFeeds ? 1 : 0
}

/** Deterministic tie-break, independent of the order `existing` came in. */
function compareExisting(a: ExistingTransaction, b: ExistingTransaction) {
  if (a.bookingDate !== b.bookingDate) {
    return a.bookingDate < b.bookingDate ? -1 : 1
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** Shown in the preview. Must never contain labels, amounts or balances. */
function conflictReason(c: Candidate): string {
  const when =
    c.dayDiff === 0
      ? 'same day'
      : `${c.dayDiff} day${c.dayDiff > 1 ? 's' : ''} apart`
  const label = c.sameMerchant
    ? ', same merchant'
    : c.similarLabel
      ? ', similar label'
      : ''
  const balance = c.sameBalance ? ', same balance' : ''
  return `Same amount, ${when}${label}${balance}`
}
