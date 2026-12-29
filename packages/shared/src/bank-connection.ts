/**
 * A bank connected through a provider (#1314, ADR 0014), for the web and the
 * phone: what is left of its consent, the accounts it feeds, the banks a tap
 * can read and reading them one after the other, a failure in French.
 */

import { currentDay } from './calendar'
import { DAY_MS } from './durations'
import { formatShortDay } from './period'

/** What the rules read of an account of the bank. */
export interface ConnectedAccount {
  id: string
  kind: 'checking' | 'savings' | 'card' | 'other'
  currency: string
  /** The Capi account it feeds; null for none. */
  accountId: string | null
  lastReadOn: string | null
}

/** What the rules read of a connection. */
export interface BankConnection {
  id: string
  bankName: string
  state: 'pending' | 'active' | 'ended'
  /** An instant, as the API gives it. */
  validUntil: string | null
  accounts: ConnectedAccount[]
}

/** What the rules read of an account of Capi. */
export interface HeldAccount {
  id: string
  type: string
  institution?: string | null
}

/** From here on the days are amber (#1315 warns on the same day). */
const SOON_DAYS = 7

export interface ConsentLeft {
  /** Whole days before the bank asks again, 0 on the last one. */
  days: number
  /** Its last day, `YYYY-MM-DD` in Europe/Paris. */
  until: string
  soon: boolean
}

/** What is left of a consent; null when it is over or was never given. */
export function consentLeft(
  { state, validUntil }: Pick<BankConnection, 'state' | 'validUntil'>,
  today: string,
): ConsentLeft | null {
  if (state !== 'active' || !validUntil) return null
  const until = currentDay(new Date(validUntil))
  const days = Math.max(
    0,
    Math.round((Date.parse(until) - Date.parse(today)) / DAY_MS),
  )
  return {
    days,
    until,
    soon: days <= SOON_DAYS,
  }
}

/**
 * « Avant le 3 janv. »: within the week, so its year says nothing;
 * the day and its month stay on one line.
 */
export const beforeDay = (until: string): string =>
  `Avant le ${formatShortDay(until, until.slice(0, 4)).replace(' ', '\u00A0')}`

export const feedsOf = ({ accounts }: Pick<BankConnection, 'accounts'>) =>
  accounts.filter(({ accountId }) => accountId !== null)

/** The banks a tap can read now: agreed to, and feeding an account. */
export const readableBanks = <T extends BankConnection>(
  connections: readonly T[],
  today: string,
): T[] =>
  connections.filter(
    (connection) =>
      consentLeft(connection, today) !== null && feedsOf(connection).length > 0,
  )

/** The day every account it feeds is read up to; null before a first read. */
export function readUntil(
  connection: Pick<BankConnection, 'accounts'>,
): string | null {
  const days = feedsOf(connection).map(({ lastReadOn }) => lastReadOn)
  if (days.length === 0 || days.includes(null)) return null
  return (days as string[]).reduce((a, b) => (a < b ? a : b))
}

const KIND_LABELS: Record<ConnectedAccount['kind'], string> = {
  checking: 'Compte courant',
  savings: 'Livret',
  card: 'Carte',
  other: 'Autre compte',
}

/** The current accounts first, whatever order the bank gives. */
export function inOrder<T extends ConnectedAccount>(
  accounts: readonly T[],
): T[] {
  const kinds = Object.keys(KIND_LABELS)
  return [...accounts].sort(
    (a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind),
  )
}

/** « Livret », numbered when the bank has several: it gives no name. */
export function connectedLabel(
  account: ConnectedAccount,
  all: readonly ConnectedAccount[],
): string {
  const same = all.filter(({ kind }) => kind === account.kind)
  const label = KIND_LABELS[account.kind]
  return same.length > 1
    ? `${label} ${same.findIndex(({ id }) => id === account.id) + 1}`
    : label
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()

/** « CIC » and « CIC Est »: the account is held at that bank. */
export function atBank(
  account: Pick<HeldAccount, 'institution'>,
  bankName: string,
): boolean {
  const held = plain(account.institution ?? '')
  const bank = plain(bankName)
  return held !== '' && (bank.startsWith(held) || held.startsWith(bank))
}

/**
 * The account each bank account most likely feeds, to be confirmed: the only
 * one of its kind at that bank, on both sides. Otherwise none, never a guess.
 */
export function suggestFeeds(
  { bankName, accounts: opened }: Pick<BankConnection, 'bankName' | 'accounts'>,
  accounts: readonly HeldAccount[],
): Record<string, string | null> {
  return Object.fromEntries(
    opened.map((account) => {
      const alone = opened.filter(({ kind }) => kind === account.kind)
      const held = accounts.filter(
        (a) => a.type === account.kind && atBank(a, bankName),
      )
      const sure =
        account.currency === 'EUR' && alone.length === 1 && held.length === 1
      return [account.id, sure ? held[0].id : null]
    }),
  )
}

/** The banks found by `query`, the user's own first. */
export function findBanks<T extends { name: string }>(
  banks: readonly T[],
  accounts: readonly HeldAccount[],
  query: string,
): T[] {
  const own = (bank: T) =>
    Number(accounts.some((account) => atBank(account, bank.name)))
  return banks
    .filter(({ name }) => plain(name).includes(plain(query)))
    .sort((a, b) => own(b) - own(a) || a.name.localeCompare(b.name, 'fr'))
}

/** An account has one feed: choosing it here takes it from the other. */
export function withFeed(
  feeds: Feeds,
  connectedAccountId: string,
  accountId: string | null,
): Feeds {
  return {
    ...Object.fromEntries(
      Object.entries(feeds).map(([id, fed]) => [
        id,
        fed === accountId ? null : fed,
      ]),
    ),
    [connectedAccountId]: accountId,
  }
}

/** The mark of a consent asked from the phone app, in front of its `state`. */
export const APP_STATE_MARK = 'app.'

/** Where the web page of the bank's return hands over to the phone app. */
export const APP_RETURN = 'capi://import/bank'

/**
 * The app's own address for a bank's answer asked from the app, or null when
 * it was asked from the web. Only `state` and `code` go on; without a code
 * (refused at the bank) the app says so.
 */
export function appReturnUrl(query: {
  state: string | null
  code: string | null
}): string | null {
  const { state, code } = query
  if (!state?.startsWith(APP_STATE_MARK)) return null
  const answer = code ? `&code=${encodeURIComponent(code)}` : ''
  return `${APP_RETURN}?state=${encodeURIComponent(state)}${answer}`
}

/** What to say when a bank, its provider or Capi does not answer. */
export function bankErrorMessage(status: number | null): string {
  switch (status) {
    case null:
      return 'Pas de connexion, réessayez'
    case 401:
      return 'Session expirée, reconnectez-vous'
    case 404:
      return 'Demande périmée, recommencez'
    case 409:
      return 'Demande refusée par la banque'
    case 429:
      return 'Trop d’essais, réessayez dans une minute'
    case 502:
      return 'La banque a refusé, réessayez plus tard'
    case 503:
      return 'La banque ne répond pas, réessayez plus tard'
    default:
      return 'Ça n’a pas marché, réessayez'
  }
}

/** The account each bank account feeds, by the bank account's id. */
export type Feeds = Record<string, string | null>

/** What reading banks gave; `TRead` is the app's own import to confirm. */
export interface BankReads<TRead> {
  reads: TRead[]
  /** The accounts read that had nothing new, by their Capi id. */
  upToDate: string[]
  /** What stopped it, in the user's words; what came before is kept. */
  problem: string | null
}

/** The calls reading a bank makes, given by each app from its own client. */
export interface BankApi<TRead> {
  setFeed: (path: {
    id: string
    connectedAccountId: string
    accountId: string | null
  }) => Promise<unknown>
  readAccount: (path: {
    id: string
    connectedAccountId: string
  }) => Promise<{ state: string; import?: TRead | null }>
  /** The HTTP status of a failed call; null when nothing answered. */
  statusOf: (error: unknown) => number | null
}

/**
 * Reads every account `connection` feeds, one after the other. `feeds` are
 * saved first (a new bank).
 */
export async function readBank<TRead>(
  connection: BankConnection,
  api: BankApi<TRead>,
  { feeds, onRead }: { feeds?: Feeds; onRead?: () => void } = {},
): Promise<BankReads<TRead>> {
  const { id } = connection
  for (const [connectedAccountId, accountId] of Object.entries(feeds ?? {})) {
    await api.setFeed({ id, connectedAccountId, accountId })
  }
  const fed = feeds
    ? connection.accounts
        .filter((account) => feeds[account.id])
        .map((account) => ({ ...account, accountId: feeds[account.id] }))
    : feedsOf(connection)
  const reads: TRead[] = []
  const upToDate: string[] = []
  for (const account of fed) {
    try {
      const read = await api.readAccount({
        id,
        connectedAccountId: account.id,
      })
      if (read.state === 'consent_ended') {
        return {
          reads,
          upToDate,
          problem: `${connection.bankName} redemande votre accord`,
        }
      }
      if (read.import) reads.push(read.import)
      else if (account.accountId) upToDate.push(account.accountId)
      onRead?.()
    } catch (error) {
      // What the accounts before it gave is still to confirm.
      return {
        reads,
        upToDate,
        problem: bankErrorMessage(api.statusOf(error)),
      }
    }
  }
  return { reads, upToDate, problem: null }
}

/**
 * Every bank in turn (the dashboard's « Importer », #1478): a bank that
 * fails does not lose what the others gave; the first failure is the one
 * told.
 */
export async function readBanks<TRead>(
  connections: readonly BankConnection[],
  api: BankApi<TRead>,
  /** After each account read: the dashboard's key fills as they come. */
  onRead?: () => void,
): Promise<BankReads<TRead>> {
  const all: BankReads<TRead> = { reads: [], upToDate: [], problem: null }
  for (const connection of connections) {
    const { reads, upToDate, problem } = await readBank(connection, api, {
      onRead,
    })
    all.reads.push(...reads)
    all.upToDate.push(...upToDate)
    all.problem ??= problem
  }
  return all
}
