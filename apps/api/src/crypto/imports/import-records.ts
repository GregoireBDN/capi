import { and, isNull, lt } from 'drizzle-orm'
import { BadRequestException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { cryptoImportsTable, type SelectCryptoImport } from '#/database/schema'
import type { CryptoImportFormat } from '#/database/schema/domain-enums'
import {
  CRYPTO_PREVIEW_VERSION,
  type CryptoImportPreviewData,
  type CryptoPreviewRow,
  type UnknownOperation,
} from './crypto-import.types'
import type { CryptoImportDto } from './dto/crypto-import.dto'
import type { Db } from './import-store'
import {
  parseCryptoExport,
  UnsupportedCryptoExportError,
} from './parsers/detect'

type ParsedCryptoExport = ReturnType<typeof parseCryptoExport>

const ci = cryptoImportsTable

/** Pending previews older than this are discarded when the next one is made. */
const PENDING_CRYPTO_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000
const FILE_NAME_MAX = 255

/** Which formats each exchange account accepts. */
export const FORMATS_BY_PROVIDER: Record<
  string,
  readonly CryptoImportFormat[]
> = {
  binance: ['binance_csv'],
  coinbase: ['coinbase_csv'],
  kraken: ['kraken_csv'],
  bitpanda: ['bitpanda_csv'],
  crypto_com: ['crypto_com_csv'],
  bitstamp: ['bitstamp_csv'],
  // An account made before its platform was known, or under another name.
  other: [
    'binance_csv',
    'coinbase_csv',
    'kraken_csv',
    'bitpanda_csv',
    'crypto_com_csv',
    'bitstamp_csv',
  ],
}
/** What a wallet account accepts (#426). */
export const WALLET_FORMATS: readonly CryptoImportFormat[] = ['ledger_live_csv']
const FORMAT_LABELS: Record<CryptoImportFormat, string> = {
  binance_csv: 'Binance',
  coinbase_csv: 'Coinbase',
  ledger_live_csv: 'Ledger Live',
  kraken_csv: 'Kraken',
  bitpanda_csv: 'Bitpanda',
  crypto_com_csv: 'Crypto.com',
  bitstamp_csv: 'Bitstamp',
}

/** Stores a pending import (and drops the stale ones). */
export async function savePreview(
  db: Db,
  meta: {
    accountId: string
    format: CryptoImportFormat
    fileName: string
    buffer: Buffer
    times: string[]
    rowCount: number
    newCount: number
    now: Date
  },
  preview: CryptoImportPreviewData,
): Promise<CryptoImportDto> {
  const { now } = meta
  const times = [...meta.times].sort()
  const created = await db.transaction(async (tx) => {
    await tx
      .delete(ci)
      .where(
        and(
          isNull(ci.committedAt),
          lt(
            ci.createdAt,
            new Date(now.getTime() - PENDING_CRYPTO_PREVIEW_TTL_MS),
          ),
        ),
      )
    const [row] = await tx
      .insert(ci)
      .values({
        accountId: meta.accountId,
        format: meta.format,
        fileName: cleanFileName(meta.fileName),
        fileHash: createHash('sha256').update(meta.buffer).digest('hex'),
        periodStart: times.length > 0 ? new Date(times[0]) : null,
        periodEnd: times.length > 0 ? new Date(times.at(-1)!) : null,
        rowCount: meta.rowCount,
        newCount: meta.newCount,
        duplicateCount: meta.rowCount - meta.newCount,
        issueCount: preview.issues.length,
        preview,
      })
      .returning()
    return row
  })
  return toDto(created)
}

export function unknownOperations(
  rows: CryptoPreviewRow[],
): UnknownOperation[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (!row.known)
      counts.set(row.operation, (counts.get(row.operation) ?? 0) + 1)
  }
  return [...counts]
    .map(([operation, count]) => ({ operation, count }))
    .sort((a, b) => b.count - a.count || a.operation.localeCompare(b.operation))
}

function cleanFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop()?.trim() ?? ''
  return (base === '' ? 'export.csv' : base).slice(0, FILE_NAME_MAX)
}

export const EMPTY_PREVIEW: CryptoImportPreviewData = {
  version: CRYPTO_PREVIEW_VERSION,
  issues: [],
  rows: [],
  mappings: [],
  unmappedTickers: [],
  unknownOperations: [],
  holdings: [],
}

export function toDto(record: SelectCryptoImport): CryptoImportDto {
  // A committed import keeps no preview (its movements are the record).
  const preview = record.preview ?? EMPTY_PREVIEW
  return {
    id: record.id,
    accountId: record.accountId,
    format: record.format,
    fileName: record.fileName,
    status: record.committedAt ? 'committed' : 'pending',
    createdAt: record.createdAt.toISOString(),
    committedAt: record.committedAt?.toISOString() ?? null,
    periodStart: record.periodStart?.toISOString() ?? null,
    periodEnd: record.periodEnd?.toISOString() ?? null,
    counts: {
      rows: record.rowCount,
      new: record.newCount,
      duplicates: record.duplicateCount,
      issues: record.issueCount,
      inserted: record.insertedCount,
    },
    issues: preview.issues,
    unknownOperations: preview.unknownOperations,
    unmappedTickers: preview.unmappedTickers,
    holdings: preview.holdings,
    rows: preview.rows.map((row) => ({
      index: row.index,
      lineNumber: row.lineNumber,
      occurredAt: row.occurredAt,
      wallet: row.wallet,
      operation: row.operation,
      kind: row.kind,
      known: row.known,
      asset: row.asset,
      quantity: row.quantity,
      eurCents: row.eurCents,
      status: row.status,
    })),
  }
}

/** The export parsed, if it is one the account takes (400 otherwise). */
export function parseExport(
  account: { cryptoSource: string | null; cryptoProvider: string | null },
  buffer: Buffer,
): ParsedCryptoExport {
  const wallet = account.cryptoSource === 'wallet'
  let parsed
  try {
    parsed = parseCryptoExport(buffer)
  } catch (error) {
    if (error instanceof UnsupportedCryptoExportError) {
      throw new BadRequestException(
        wallet
          ? 'Not a Ledger Live operations export'
          : 'Not an export of a known crypto platform',
      )
    }
    throw error
  }
  const accepted = wallet
    ? WALLET_FORMATS
    : FORMATS_BY_PROVIDER[account.cryptoProvider ?? 'other']
  if (!accepted.includes(parsed.format)) {
    throw new BadRequestException(
      `This is a ${FORMAT_LABELS[parsed.format]} export; the account is not`,
    )
  }
  return parsed
}
