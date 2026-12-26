import type {
  AccountDto,
  BankConnectionDto,
  ConnectableBankDto,
  ConnectedBankAccountDto,
} from '#/api'
import { currentDay } from '@capi/shared/calendar'
import { DAY_MS } from '@capi/shared/durations'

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
  { state, validUntil }: Pick<BankConnectionDto, 'state' | 'validUntil'>,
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

export const feedsOf = ({ accounts }: BankConnectionDto) =>
  accounts.filter(({ accountId }) => accountId !== null)

/** The banks a tap can read now: agreed to, and feeding an account. */
export const readableBanks = (
  connections: readonly BankConnectionDto[],
  today: string,
): BankConnectionDto[] =>
  connections.filter(
    (connection) =>
      consentLeft(connection, today) !== null && feedsOf(connection).length > 0,
  )

/** The day every account it feeds is read up to; null before a first read. */
export function readUntil(connection: BankConnectionDto): string | null {
  const days = feedsOf(connection).map(({ lastReadOn }) => lastReadOn)
  if (days.length === 0 || days.includes(null)) return null
  return (days as string[]).reduce((a, b) => (a < b ? a : b))
}

const KIND_LABELS: Record<ConnectedBankAccountDto['kind'], string> = {
  checking: 'Compte courant',
  savings: 'Livret',
  card: 'Carte',
  other: 'Autre compte',
}

/** The current accounts first, whatever order the bank gives. */
export function inOrder(
  accounts: readonly ConnectedBankAccountDto[],
): ConnectedBankAccountDto[] {
  const kinds = Object.keys(KIND_LABELS)
  return [...accounts].sort(
    (a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind),
  )
}

/** « Livret », numbered when the bank has several: it gives no name. */
export function connectedLabel(
  account: ConnectedBankAccountDto,
  all: readonly ConnectedBankAccountDto[],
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
function atBank(account: AccountDto, bankName: string): boolean {
  const held = plain(account.institution ?? '')
  const bank = plain(bankName)
  return held !== '' && (bank.startsWith(held) || held.startsWith(bank))
}

/**
 * The account each bank account most likely feeds, to be confirmed: the only
 * one of its kind at that bank, on both sides. Otherwise none, never a guess.
 */
export function suggestFeeds(
  { bankName, accounts: opened }: BankConnectionDto,
  accounts: readonly AccountDto[],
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
export function findBanks(
  banks: readonly ConnectableBankDto[],
  accounts: readonly AccountDto[],
  query: string,
): ConnectableBankDto[] {
  const own = (bank: ConnectableBankDto) =>
    Number(accounts.some((account) => atBank(account, bank.name)))
  return banks
    .filter(({ name }) => plain(name).includes(plain(query)))
    .sort((a, b) => own(b) - own(a) || a.name.localeCompare(b.name, 'fr'))
}
