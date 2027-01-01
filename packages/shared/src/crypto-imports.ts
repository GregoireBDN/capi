/**
 * What a platform's or a wallet's file says once read (#128, #426, #1954),
 * for the web and the phone: its name, its lines, its period, what could
 * not be read, and why the API refused it.
 */

import type { ApiRefusal } from './crypto-sources'
import { formatQuantity } from './crypto-format'

/** Largest file the API accepts (mirrors `IMPORT_FILE_MAX_BYTES`). */
export const MAX_EXPORT_BYTES = 5 * 1024 * 1024

export type CryptoExportFormat =
  | 'binance_csv'
  | 'coinbase_csv'
  | 'ledger_live_csv'
  | 'kraken_csv'
  | 'bitpanda_csv'
  | 'crypto_com_csv'
  | 'bitstamp_csv'

export const EXPORT_FORMAT_LABELS: Record<CryptoExportFormat, string> = {
  binance_csv: 'Binance',
  coinbase_csv: 'Coinbase',
  ledger_live_csv: 'Ledger',
  kraken_csv: 'Kraken',
  bitpanda_csv: 'Bitpanda',
  crypto_com_csv: 'Crypto.com',
  bitstamp_csv: 'Bitstamp',
}

export type CryptoMovementKind =
  | 'buy'
  | 'sell'
  | 'convert'
  | 'fee'
  | 'deposit'
  | 'withdrawal'
  | 'transfer_internal'
  | 'income'
  | 'other'
  | 'observed_in'
  | 'observed_out'

export const MOVEMENT_KIND_LABELS: Record<CryptoMovementKind, string> = {
  buy: 'Achat',
  sell: 'Vente',
  convert: 'Conversion',
  fee: 'Frais',
  deposit: 'Dépôt',
  withdrawal: 'Retrait',
  transfer_internal: 'Transfert interne',
  income: 'Revenu',
  other: 'Inconnue',
  observed_in: 'Arrivée',
  observed_out: 'Départ',
}

const dateTime = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const day = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** `10/01/2025 10:05`, Paris time. */
export function formatInstant(iso: string): string {
  return dateTime.format(new Date(iso))
}

/** « du 10 janv. 2025 au 7 févr. 2025 » (Paris days), null without lines. */
export function periodText(file: {
  periodStart: string | null
  periodEnd: string | null
}): string | null {
  if (!file.periodStart || !file.periodEnd) return null
  const start = day.format(new Date(file.periodStart))
  const end = day.format(new Date(file.periodEnd))
  return start === end ? `le ${start}` : `du ${start} au ${end}`
}

/** « Lignes 3, 5 et 8 » for the skipped lines. */
export function lineList(lines: readonly number[]): string {
  if (lines.length === 1) return `Ligne ${lines[0]}`
  const shown = lines.slice(0, 10)
  const rest = lines.length - shown.length
  const text =
    rest > 0
      ? `${shown.join(', ')} et ${rest} autre${rest > 1 ? 's' : ''}`
      : `${shown.slice(0, -1).join(', ')} et ${shown.at(-1)}`
  return `Lignes ${text}`
}

export const countOf = (count: number, one: string, many: string) =>
  `${count.toLocaleString('fr-FR')} ${count > 1 ? many : one}`

/** A CSV by its name or its type: nothing else is sent. */
export function isCsvFile(file: { name: string; type?: string }): boolean {
  return /\.csv$/i.test(file.name) || (file.type?.includes('csv') ?? false)
}

/** What is wrong with a picked file before it is sent, or null. */
export function exportFileRefusal(file: {
  name: string
  type?: string
  size?: number
}): string | null {
  if (/\.zip$/i.test(file.name)) return 'Ouvre d’abord le .zip, puis le .csv'
  if (!isCsvFile(file)) return 'Il faut le fichier .csv'
  return (file.size ?? 0) > MAX_EXPORT_BYTES ? 'Ce fichier dépasse 5 Mo' : null
}

/** The platform a refusal names: « This is a Kraken export; … ». */
const OF_ANOTHER = /^This is a (.+?) (?:export|purchase history)/

const MESSAGES: readonly [RegExp, string][] = [
  [
    /^The file has more than/,
    'Plus de 20 000 lignes : exporter une période plus courte',
  ],
  [
    /^Not a Ledger Live/,
    'Ce n’est pas l’historique exporté depuis Ledger (CSV)',
  ],
  [
    /^This is a Ledger Live export/,
    'C’est un historique Ledger : à déposer dans le compte Ledger',
  ],
  [
    /^Not an export of a known/,
    'Fichier pas reconnu : il faut l’export des transactions, en CSV',
  ],
  [/archived/, 'Ce compte est archivé : plus d’import possible'],
]

const STATUS: Partial<Record<number, string>> = {
  401: 'Session expirée, reconnectez-vous',
  404: 'Cet import n’existe plus, à renvoyer',
  409: 'Cet import est déjà validé ou a expiré, à renvoyer',
  413: 'Ce fichier dépasse 5 Mo',
  429: 'Trop d’essais, à refaire dans un instant',
}

/** Why an upload, a commit or a discard failed, in French. */
export function exportRefusal(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) return 'Pas de connexion'
  if (refusal.status !== 400)
    return STATUS[refusal.status] ?? 'Ça n’a pas marché'
  const message = refusal.apiMessage ?? ''
  const known = MESSAGES.find(([pattern]) => pattern.test(message))
  if (known) return known[1]
  const other = OF_ANOTHER.exec(message)?.[1]
  return other
    ? `C’est un export ${other} : à déposer dans le compte ${other}`
    : 'Ce fichier n’a pas pu être lu'
}

/** What « Capi a lu » needs of the preview of a file. */
export interface ReadExport {
  format: CryptoExportFormat
  periodStart: string | null
  periodEnd: string | null
  counts: { new: number; duplicates: number; issues: number }
  issues: readonly { lineNumber: number }[]
  unknownOperations: readonly { operation: string; count: number }[]
  holdings: readonly {
    symbol: string
    name: string | null
    quantity: string
    status: 'ok' | 'negative' | 'unmapped'
  }[]
}

/** « 214 opérations, du 3 mars 2023 au 30 déc. 2026 ». */
export function readSummary(read: ReadExport): string {
  const { new: fresh, duplicates } = read.counts
  const count =
    fresh === 0 && duplicates > 0
      ? 'Rien de nouveau'
      : countOf(fresh, 'opération', 'opérations')
  return [count, periodText(read)].filter(Boolean).join(', ')
}

/** What the file leaves to know, one short line each; none when all read. */
export function readWarnings(read: ReadExport): string[] {
  const missing = read.holdings.filter(({ status }) => status === 'negative')
  const unknown = read.unknownOperations.map(({ operation }) => operation)
  return [
    missing.length > 0 &&
      `Il manque le début pour ${missing.map(({ symbol }) => symbol).join(', ')} : ajoute aussi un relevé plus ancien.`,
    unknown.length > 0 &&
      `Opérations inconnues, comptées quand même : ${unknown.join(', ')}.`,
    read.issues.length > 0 &&
      `${lineList(read.issues.map(({ lineNumber }) => lineNumber))} : pas lisible.`,
  ].filter((line) => line !== false)
}

/** The coins a file adds up to, those with something left only. */
export function readCoins<T extends ReadExport['holdings'][number]>(
  holdings: readonly T[],
): T[] {
  return holdings.filter(
    ({ quantity, status }) => status === 'ok' && /[1-9]/.test(quantity),
  )
}

/** « 0,032 BTC », beside a coin's name. */
export const readQuantityText = (coin: { quantity: string; symbol: string }) =>
  `${formatQuantity(coin.quantity)} ${coin.symbol}`
