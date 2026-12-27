/**
 * « Importer » (#1478), for the web and the phone: one key that reads every
 * connected bank and wallet, the day of the last import, the hour it stays
 * away after a read that went well, and the steps shown afterwards.
 */

import { currentDay } from './calendar'
import { MINUTE_MS } from './durations'

/** How long the key stays away after a read that went well. */
const QUIET_MS = 60 * MINUTE_MS

/**
 * Whether everything was read less than an hour ago on this device; `at` is
 * when it last was, 0 when never.
 */
export const readLately = (at: number, now: number): boolean =>
  at > 0 && now - at < QUIET_MS

/** What the rules read of an account. */
export interface SyncedAccount {
  cryptoSource?: string | null
  cryptoSyncedAt?: string | null
  archivedAt?: string | null
}

/** A crypto account read from its public keys (a Ledger), still open. */
export const isWallet = (account: SyncedAccount): boolean =>
  account.cryptoSource === 'wallet' && !account.archivedAt

/**
 * The day of the last import, `YYYY-MM-DD` in Europe/Paris: the latest of a
 * bank's read, a wallet's and this device's last « Importer » (`at`, 0 when
 * never); null when nothing was ever read.
 */
export function lastImportDay(
  at: number,
  imports: readonly { source: string; createdAt: string }[],
  accounts: readonly SyncedAccount[],
): string | null {
  const times = [
    at,
    ...imports
      .filter(({ source }) => source === 'bank_connection')
      .map(({ createdAt }) => Date.parse(createdAt)),
    ...accounts
      .filter(isWallet)
      .map(({ cryptoSyncedAt }) => Date.parse(cryptoSyncedAt ?? '')),
  ].filter((time) => time > 0)
  return times.length > 0 ? currentDay(new Date(Math.max(...times))) : null
}

/** A placement read on its chain: what it is worth, and since the last read. */
export interface PlacementChange {
  name: string
  valueCents: number
  deltaCents: number
}

/** What the rules read of a crypto account in the portfolio. */
interface PortfolioAccount {
  accountId: string
  name: string
  source: string | null
  valueCents: number
}

/**
 * How far each wallet's value moved over a read: the portfolio before it
 * against the portfolio after (coins and prices together).
 */
export function walletChanges(
  before: readonly PortfolioAccount[],
  after: readonly PortfolioAccount[],
): PlacementChange[] {
  const was = new Map(
    before.map(({ accountId, valueCents }) => [accountId, valueCents]),
  )
  return after
    .filter(({ source }) => source === 'wallet')
    .map(({ accountId, name, valueCents }) => ({
      name,
      valueCents,
      deltaCents: valueCents - (was.get(accountId) ?? valueCents),
    }))
}

/** What a read of everything shows after its statements. */
export interface SyncAfter {
  /** Names of the accounts read that had nothing new. */
  unchanged: string[]
  placements: PlacementChange[]
}

/** A read of everything, in steps. */
export interface SyncRun {
  /** Statements to confirm, one step each. */
  statements: number
  after: SyncAfter
}

export type AfterStep = 'unchanged' | 'placements'

/** The steps after the statements: « Rien de nouveau », « Placements ». */
export function afterSteps(after: SyncAfter): AfterStep[] {
  return [
    ...(after.unchanged.length > 0 ? (['unchanged'] as const) : []),
    ...(after.placements.length > 0 ? (['placements'] as const) : []),
  ]
}

/**
 * Where the statement shown stands among the steps of a sync, from 1, with
 * `left` statements waiting after it; null outside a sync.
 */
export function statementStep(
  sync: SyncRun | null,
  left: number,
): { at: number; total: number } | null {
  if (!sync) return null
  return {
    at: sync.statements - left,
    total: sync.statements + afterSteps(sync.after).length,
  }
}

/** The words of the summary's steps. */
export const AFTER_TITLES: Record<AfterStep, string> = {
  unchanged: 'Rien de nouveau',
  placements: 'Placements',
}

/** What the placements read moved by, all together. */
export const placementsDelta = (placements: readonly PlacementChange[]) =>
  placements.reduce((total, { deltaCents }) => total + deltaCents, 0)
