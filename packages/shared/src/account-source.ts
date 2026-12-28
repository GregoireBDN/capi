/**
 * Where an account's operations come from (#1524, the owner's « une source
 * par compte », 2026-12-27): a connected bank, files or its balance alone.
 * Read from what exists (the bank's feeds, `balanceOnly`), for the web and
 * the phone app: nothing stores it.
 */

import { atBank, connectedLabel, consentLeft } from './bank-connection'
import type { BankConnection, ConnectedAccount } from './bank-connection'

export type SourceKind = 'bank' | 'file' | 'balance'

/** A bank's account an account of Capi is, or may be, fed by. */
export interface BankFeed {
  connectionId: string
  connectedAccountId: string
  bankName: string
  /** « Livret 2 »: the bank gives no name. */
  label: string
}

export interface AccountSource {
  kind: SourceKind
  /** The bank that feeds it, when `kind` is `bank`. */
  feed?: BankFeed
  /** Its consent is over: the account waits, a file is still accepted. */
  renew?: boolean
}

/** What the rules read of an account of Capi. */
interface SourcedAccount {
  id: string
  type: string
  balanceOnly: boolean
  institution?: string | null
}

export const SOURCE_LABELS: Record<SourceKind, string> = {
  bank: 'Banque reliée',
  file: 'Fichier',
  balance: 'Solde seul',
}

/** Only checking and savings accounts choose a source. */
export const takesSource = ({ type }: Pick<SourcedAccount, 'type'>): boolean =>
  type === 'checking' || type === 'savings'

const feedOf = (
  { id, bankName, accounts }: BankConnection,
  opened: ConnectedAccount,
): BankFeed => ({
  connectionId: id,
  connectedAccountId: opened.id,
  bankName,
  label: connectedLabel(opened, accounts),
})

/** The account's source today. A consent only asked for feeds nothing. */
export function accountSource(
  account: Pick<SourcedAccount, 'id' | 'balanceOnly'>,
  connections: readonly BankConnection[],
  today: string,
): AccountSource {
  if (account.balanceOnly) return { kind: 'balance' }
  for (const connection of connections) {
    if (connection.state === 'pending') continue
    const opened = connection.accounts.find(
      ({ accountId }) => accountId === account.id,
    )
    if (opened)
      return {
        kind: 'bank',
        feed: feedOf(connection, opened),
        renew: consentLeft(connection, today) === null,
      }
  }
  return { kind: 'file' }
}

/** The row's few words: « CIC », « CIC · à renouveler », « Fichier ». */
export function sourceSummary(source: AccountSource): string {
  if (source.kind !== 'bank' || !source.feed) return SOURCE_LABELS[source.kind]
  return source.renew
    ? `${source.feed.bankName} · à renouveler`
    : source.feed.bankName
}

/**
 * The sources offered: a bank only where a provider is set up, or to the
 * account one already feeds.
 */
export function offeredSources(
  source: AccountSource,
  available: boolean,
): SourceKind[] {
  return available || source.kind === 'bank'
    ? ['bank', 'file', 'balance']
    : ['file', 'balance']
}

/**
 * The bank accounts that could feed `account` now: in euros, under a consent
 * that runs, feeding nothing yet. Its own kind and its own bank come first.
 */
export function bankFeedsFor(
  account: SourcedAccount,
  connections: readonly BankConnection[],
  today: string,
): BankFeed[] {
  const rank = (connection: BankConnection, opened: ConnectedAccount) =>
    Number(opened.kind === account.type) * 2 +
    Number(atBank(account, connection.bankName))
  return connections
    .filter((connection) => consentLeft(connection, today) !== null)
    .flatMap((connection) =>
      connection.accounts
        .filter(
          ({ accountId, currency, kind }) =>
            accountId === null &&
            currency === 'EUR' &&
            (kind === 'checking' || kind === 'savings'),
        )
        .map((opened) => ({ connection, opened })),
    )
    .sort((a, b) => rank(b.connection, b.opened) - rank(a.connection, a.opened))
    .map(({ connection, opened }) => feedOf(connection, opened))
}

/**
 * « Solde seul » is refused to an account that holds a statement or a bank's
 * operation (#775, kept on the owner's word): said before it is asked.
 */
export const balanceRefused = (
  source: AccountSource,
  statements: number,
): boolean => source.kind !== 'balance' && statements > 0

/** What a change does, in a few words; null when nothing changes. */
export function changeWords(from: SourceKind, to: SourceKind): string | null {
  if (from === to) return null
  if (to === 'balance') return 'Le solde se tape à la main'
  if (to === 'file') return from === 'bank' ? 'Tout est gardé' : null
  return from === 'file'
    ? 'Lu depuis le dernier relevé'
    : 'Lu sur les 90 derniers jours'
}

/** The calls a change makes, given by each app from its own client. */
export interface SourceApi {
  setBalanceOnly: (accountId: string, balanceOnly: boolean) => Promise<unknown>
  setFeed: (path: {
    id: string
    connectedAccountId: string
    accountId: string | null
  }) => Promise<unknown>
}

/**
 * Changes an account's source with the calls that exist: the `balanceOnly`
 * switch and the bank's feed. Turning to « Solde seul » ends the feed by
 * itself (a trigger), so nothing is unlinked first.
 */
export async function saveSource(
  change: {
    accountId: string
    from: AccountSource
    to: SourceKind
    /** The bank's account to read from, when `to` is `bank`. */
    feed?: BankFeed
  },
  api: SourceApi,
): Promise<void> {
  const { accountId, from, to, feed } = change
  if (to === from.kind) return
  if (to === 'balance') {
    await api.setBalanceOnly(accountId, true)
    return
  }
  if (from.kind === 'balance') await api.setBalanceOnly(accountId, false)
  if (to === 'file' && from.feed)
    await api.setFeed({
      id: from.feed.connectionId,
      connectedAccountId: from.feed.connectedAccountId,
      accountId: null,
    })
  if (to === 'bank' && feed)
    await api.setFeed({
      id: feed.connectionId,
      connectedAccountId: feed.connectedAccountId,
      accountId,
    })
}

/**
 * What the panel's main key does: keep the choice, renew a consent that is
 * over, or go and connect a bank when none could feed the account.
 */
export function sourceStep(
  source: AccountSource,
  chosen: SourceKind,
  feeds: readonly BankFeed[],
): 'same' | 'save' | 'renew' | 'link' {
  if (chosen === source.kind)
    return chosen === 'bank' && source.renew ? 'renew' : 'same'
  return chosen === 'bank' && feeds.length === 0 ? 'link' : 'save'
}

/** What the server's refusal of a change says. */
export function sourceErrorMessage(status: number | null): string {
  switch (status) {
    case null:
      return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
    case 401:
      return 'Votre session a expiré. Reconnectez-vous.'
    case 404:
      return 'Ce compte ou cette banque n’existe plus.'
    case 409:
      return 'Ce compte a déjà des opérations.'
    default:
      return 'Une erreur est survenue. Réessayez.'
  }
}
