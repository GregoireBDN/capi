/**
 * Reading everything connected at the first opening of the day (#1831), for
 * the web and the phone: what is due, what waits to be confirmed, what the
 * dashboard's key says of it, and the steps shown once it is pressed.
 */

import { feedsOf, readableBanks } from './bank-connection'
import type { BankConnection } from './bank-connection'
import { currentDay } from './calendar'
import { addDays } from './days'

/** What the rules read of an account. */
export interface SyncedAccount {
  cryptoSource?: string | null
  cryptoSyncedAt?: string | null
  archivedAt?: string | null
}

/** What the rules read of an import. */
export interface SyncedImport {
  id: string
  accountId: string
  source: string
  status: string
  createdAt: string
  counts: { new: number }
}

/** A crypto account read from its public keys (a Ledger), still open. */
export const isWallet = (account: SyncedAccount): boolean =>
  account.cryptoSource === 'wallet' && !account.archivedAt

const dayOf = (at: string) => currentDay(new Date(at))

/** The banks' statements read and not confirmed yet, the oldest first. */
export const waitingReads = <T extends SyncedImport>(
  imports: readonly T[],
): T[] =>
  imports
    .filter(
      ({ source, status }) =>
        source === 'bank_connection' && status === 'pending',
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

/**
 * The banks with something left to read today, each with those accounts
 * only. A read stops at the day before: an account read up to there, or
 * whose statement read today waits, has nothing more to give, whichever
 * device read it.
 */
export function banksDue<T extends BankConnection>(
  connections: readonly T[],
  imports: readonly SyncedImport[],
  today: string,
): T[] {
  const yesterday = addDays(today, -1)
  const waiting = new Set(
    waitingReads(imports)
      .filter(({ createdAt }) => dayOf(createdAt) === today)
      .map(({ accountId }) => accountId),
  )
  return readableBanks(connections, today)
    .map((bank) => ({
      ...bank,
      accounts: feedsOf(bank).filter(
        ({ accountId, lastReadOn }) =>
          !waiting.has(accountId!) &&
          (lastReadOn === null || lastReadOn < yesterday),
      ),
    }))
    .filter(({ accounts }) => accounts.length > 0)
}

/** Whether a wallet was not read on its chains today. */
export const walletsDue = (
  accounts: readonly SyncedAccount[],
  today: string,
): boolean =>
  accounts.some(
    (account) =>
      isWallet(account) &&
      (!account.cryptoSyncedAt || dayOf(account.cryptoSyncedAt) < today),
  )

/**
 * Whether this device already read by itself today; `at` is when it last
 * did, 0 when never. Once a day: a bank that does not answer is not asked
 * at every opening, nor a statement thrown away read again at once.
 */
export const readToday = (at: number, today: string): boolean =>
  at > 0 && currentDay(new Date(at)) === today

/** What the dashboard's key shows; null: no key. */
export type SyncFace =
  | { kind: 'reading' }
  /** Statements to confirm, and their new operations. */
  | { kind: 'news'; operations: number }
  /** Read by itself today, and a bank still has days to give. */
  | { kind: 'again' }
  /** Just read, nothing to confirm. */
  | { kind: 'upToDate' }
  | null

export function syncFace({
  reading,
  waiting,
  due,
  justRead,
}: {
  reading: boolean
  waiting: readonly SyncedImport[]
  /** Banks that still have something to read. */
  due: boolean
  /** A read ended on this page. */
  justRead: boolean
}): SyncFace {
  if (reading) return { kind: 'reading' }
  if (waiting.length > 0) {
    const operations = waiting.reduce((sum, { counts }) => sum + counts.new, 0)
    return { kind: 'news', operations }
  }
  if (due) return { kind: 'again' }
  return justRead ? { kind: 'upToDate' } : null
}

/** The key's words; the count of new operations stands beside them. */
export function syncWords(face: NonNullable<SyncFace>): string {
  switch (face.kind) {
    case 'reading':
      return 'Lecture…'
    case 'news':
      if (face.operations === 0) return 'Relevé à valider'
      return face.operations > 1 ? 'Nouvelles opérations' : 'Nouvelle opération'
    case 'again':
      return 'Relire la banque'
    case 'upToDate':
      return 'À jour'
  }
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
