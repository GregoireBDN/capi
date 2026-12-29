/**
 * Relevés (#540, #1277), for the web and the phone: an account's imports,
 * which of its months they cover, where a file probably goes, and the
 * page's words. Days are `YYYY-MM-DD` strings, months `YYYY-MM`.
 */

import { currentDay, monthOf, shiftMonth } from './calendar'
import type { AccountKind } from './dashboard'
import { DAY_MS } from './durations'
import { plural } from './plural'

/** What the rules read of an import. */
export interface ImportItem {
  id: string
  accountId: string
  accountName: string
  fileName: string
  status: 'pending' | 'committed'
  periodStart: string | null
  periodEnd: string | null
  createdAt: string
  committedAt: string | null
}

/** What the rules read of a bank account. */
export interface StatementAccount {
  id: string
  name: string
  type: AccountKind
  institution: string | null
}

const shortDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const shortDayYear = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-11-25` → "25 nov.", with the year when it is not `thisYear`. */
export function formatShortDay(date: string, thisYear?: string): string {
  const value = new Date(`${date}T00:00:00Z`)
  return (date.slice(0, 4) === thisYear ? shortDay : shortDayYear).format(value)
}

/** "1 → 28 févr.", "3 janv. → 2 mars 2025", or "—" when unknown (#540). */
export function formatShortPeriod(
  start: string | null,
  end: string | null,
  thisYear?: string,
): string {
  if (!start || !end) return '—'
  const to = formatShortDay(end, thisYear)
  if (start === end) return to
  if (monthOf(start) === monthOf(end)) {
    return `${Number(start.slice(8))} → ${to}`
  }
  return `${formatShortDay(start, end.slice(0, 4))} → ${to}`
}

/**
 * One month of an account's strip on Relevés (#540):
 * - `full`: its days are in committed imports (a few days at an edge apart);
 * - `partial`: some of its days are;
 * - `gap`: none, while an earlier month is: a statement is missing;
 * - `before`: none, before the account's first import (nothing to miss);
 * - `current`: the current month with nothing yet (not missing yet).
 */
export type MonthCoverage = 'full' | 'partial' | 'gap' | 'before' | 'current'

export interface CoverageMonth {
  /** `YYYY-MM`. */
  month: string
  coverage: MonthCoverage
}

/** Days a statement may leave out at its edges (no booking on the 1st). */
const EDGE_DAYS = 3
/** Two statements this close are one stretch (no missing statement). */
const JOIN_DAYS = 7
/** The months of an account's strip. */
const STRIP_MONTHS = 12

/** `YYYY-MM-DD` → days since the epoch, as a calendar day (no time zone). */
function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

function monthBounds(month: string): [number, number] {
  const first = dayNumber(`${month}-01`)
  const last = dayNumber(`${shiftMonth(month, 1)}-01`) - 1
  return [first, last]
}

type Period = Pick<ImportItem, 'status' | 'periodStart' | 'periodEnd'>

/** The committed periods as merged stretches of days, oldest first. */
function stretches(imports: readonly Period[]): [number, number][] {
  const periods = imports
    .filter(
      (item) =>
        item.status === 'committed' && item.periodStart && item.periodEnd,
    )
    .map(
      (item) =>
        [dayNumber(item.periodStart!), dayNumber(item.periodEnd!)] as [
          number,
          number,
        ],
    )
    .sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [start, end] of periods) {
    const last = merged.at(-1)
    if (last && start <= last[1] + JOIN_DAYS) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/**
 * The `count` months up to `today`'s, oldest first, each with how much of it
 * the account's committed imports cover. `today` is Europe/Paris's day.
 */
export function coverageMonths(
  imports: readonly Period[],
  today: string,
  count = STRIP_MONTHS,
): CoverageMonth[] {
  const covered = stretches(imports)
  const firstDay = covered.at(0)?.[0]
  const thisMonth = monthOf(today)
  const todayNumber = dayNumber(today)
  return Array.from({ length: count }, (_, index) => {
    const month = shiftMonth(thisMonth, index - count + 1)
    const [first, monthLast] = monthBounds(month)
    const last = Math.min(monthLast, todayNumber)
    let days = 0
    for (const [start, end] of covered) {
      const from = Math.max(start, first)
      const to = Math.min(end, last)
      if (to >= from) days += to - from + 1
    }
    const length = last - first + 1
    let coverage: MonthCoverage
    if (month === thisMonth) {
      coverage = days === 0 ? 'current' : 'partial'
    } else if (days === 0) {
      coverage = firstDay === undefined || firstDay > last ? 'before' : 'gap'
    } else {
      coverage = days >= length - EDGE_DAYS ? 'full' : 'partial'
    }
    return { month, coverage }
  })
}

const SPOKEN: Record<MonthCoverage, string> = {
  full: 'importé',
  partial: 'en partie',
  gap: 'manquant',
  before: 'avant le premier import',
  current: 'en cours',
}

const monthYearName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

const firstOf = (month: string) => new Date(`${month}-01T00:00:00Z`)

/** « mars 2026 : manquant », what a month of the strip says aloud. */
export const coverageLabel = ({ month, coverage }: CoverageMonth): string =>
  `${monthYearName.format(firstOf(month))} : ${SPOKEN[coverage]}`

/** « mars », « juin »: the months a statement is missing for. */
export function missingMonths(months: readonly CoverageMonth[]): string[] {
  return months
    .filter(({ coverage }) => coverage === 'gap')
    .map(({ month }) => monthName.format(firstOf(month)))
}

/** An account of Relevés with its imports, newest first. */
export interface AccountImports<
  T extends ImportItem = ImportItem,
> extends StatementAccount {
  imports: T[]
}

const writtenAt = (item: ImportItem) => item.committedAt ?? item.createdAt

/**
 * Each bank account's imports, grouped, plus any other account an import
 * went to (an archived one): one card each, newest import first, the
 * account `firstId` before the others.
 */
export function groupByAccount<T extends ImportItem>(
  accounts: readonly StatementAccount[],
  imports: readonly T[],
  firstId?: string,
): AccountImports<T>[] {
  const groups = new Map<string, AccountImports<T>>(
    accounts.map((a) => [
      a.id,
      {
        id: a.id,
        name: a.name,
        type: a.type,
        institution: a.institution,
        imports: [],
      },
    ]),
  )
  for (const item of imports) {
    let group = groups.get(item.accountId)
    if (!group) {
      group = {
        id: item.accountId,
        name: item.accountName,
        type: 'checking',
        institution: null,
        imports: [],
      }
      groups.set(item.accountId, group)
    }
    group.imports.push(item)
  }
  for (const group of groups.values()) {
    group.imports.sort((a, b) => writtenAt(b).localeCompare(writtenAt(a)))
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.id === firstId) - Number(a.id === firstId),
  )
}

/** What an account's card says of its imports. */
export interface ImportsStatus {
  /** The months a statement is missing for, « mars », « juin ». */
  missing: string[]
  /** A preview waits to be validated (not the one open now). */
  waiting: boolean
  /** The day of the last import, « 8 déc. »; null without one. */
  last: string | null
}

export function importsStatus(
  group: Pick<AccountImports, 'imports'>,
  today: string,
  activeId?: string,
): ImportsStatus {
  const last = group.imports.find((item) => item.status === 'committed')
  return {
    missing: missingMonths(coverageMonths(group.imports, today)),
    waiting: group.imports.some(
      (item) => item.status === 'pending' && item.id !== activeId,
    ),
    last: last
      ? formatShortDay(currentDay(new Date(writtenAt(last))), today.slice(0, 4))
      : null,
  }
}

/** « Manque mars, juin », « 8 déc. », « Aucun »: the line under the name. */
export function statusLine({ missing, waiting, last }: ImportsStatus): string {
  if (missing.length > 0) return `Manque ${missing.join(', ')}`
  if (last) return last
  return waiting ? 'Aperçu en attente' : 'Aucun'
}

/**
 * What is wrong with an account's statements, in a few words for a pill
 * (the owner, 2026-12-26): the month missing, how many are, else how many
 * balance gaps; null when nothing is.
 */
export function statementWarning(
  missing: readonly string[],
  gaps: number,
): string | null {
  if (missing.length > 1) return `Manque ${missing.length} mois`
  if (missing.length === 1) return `Manque ${missing[0]}`
  return gaps > 0 ? plural(gaps, 'écart') : null
}

/** « +42 · 8 déc. »: under a committed import's period, what it added and when. */
export function shortImportLine(
  item: ImportItem & { counts: { inserted: number } },
  thisYear: string,
): string {
  const added = `+${item.counts.inserted}`
  return item.committedAt
    ? `${added} · ${formatShortDay(currentDay(new Date(item.committedAt)), thisYear)}`
    : added
}

/**
 * A file name without its dates (« releve_2026-11-25.csv » → « releve_.csv »):
 * the next export of the same account has the same one.
 */
export function fileStem(name: string): string {
  return name
    .toLowerCase()
    .replace(/\d{4}[-_.]?\d{2}[-_.]?\d{2}|\d{2}[-_.]\d{2}[-_.]\d{4}/g, '')
    .replace(/\(\d+\)/g, '')
    .replace(/\s+/g, '')
}

type Sent = Pick<ImportItem, 'accountId' | 'fileName' | 'createdAt'>

/**
 * The account a file probably goes to (#540): the one the last file of the
 * same name (dates apart) went to, among `accounts`.
 */
export function guessAccountId(
  fileName: string,
  imports: readonly Sent[],
  accounts: readonly { id: string }[],
): string | undefined {
  const stem = fileStem(fileName)
  const match = imports
    .filter(
      (item) =>
        fileStem(item.fileName) === stem &&
        accounts.some((a) => a.id === item.accountId),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .at(0)
  return match?.accountId
}

/** The account shown first: the page's, else the last import's, else the first. */
export function firstAccountId(
  accounts: readonly { id: string }[],
  imports: readonly Sent[] | undefined,
  defaultAccountId: string | undefined,
): string {
  const known = (id: string | undefined) =>
    accounts.some((a) => a.id === id) ? id : undefined
  const latest = [...(imports ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .find((item) => known(item.accountId))
  return (
    known(defaultAccountId) ?? latest?.accountId ?? accounts.at(0)?.id ?? ''
  )
}

const TYPE_LABEL: Partial<Record<AccountKind, string>> = {
  checking: 'Compte courant',
  savings: 'Livret',
}

/**
 * "Livret A · CIC" for the account a file goes to (#540); the type too only
 * when two accounts would read the same: "Compte joint · Compte courant
 * (CIC)".
 */
export function accountLabel(
  account: StatementAccount,
  accounts: readonly StatementAccount[],
): string {
  const short = (a: StatementAccount) =>
    a.institution ? `${a.name} · ${a.institution}` : a.name
  const label = short(account)
  if (accounts.filter((a) => short(a) === label).length < 2) return label
  const type = TYPE_LABEL[account.type] ?? account.type
  const name =
    account.name.toLowerCase() === type.toLowerCase()
      ? account.name
      : `${account.name} · ${type}`
  return account.institution ? `${name} (${account.institution})` : name
}

/** What undoing a committed import deletes and puts back (#371). */
export interface UndoFigures {
  fileName: string
  accountName: string
  inserted: number
  /** Rows edited by hand, deleted with their edits. */
  edited: number
  /** Manual entries absorbed by reconciliation, put back. */
  absorbed: number
}

/**
 * The undo confirmation: the rows deleted, then, when there are any, how
 * many were edited by hand (their edits are lost, a re-import brings back
 * the bank rows only) and how many had absorbed a manual entry (put back as
 * one). Without either, the plain sentence.
 */
export function undoDescription({
  fileName,
  accountName,
  inserted,
  edited,
  absorbed,
}: UndoFigures): string {
  const deleted = `${plural(inserted, 'opération ajoutée', 'opérations ajoutées')} par « ${fileName} » sur ${accountName} ${inserted > 1 ? 'seront supprimées' : 'sera supprimée'}`
  if (edited === 0 && absorbed === 0) {
    return `${deleted}. Cette action est irréversible.`
  }
  const among = [
    edited > 0 &&
      `${edited} ${edited > 1 ? 'modifiées' : 'modifiée'} à la main`,
    absorbed > 0 &&
      `${absorbed} ${absorbed > 1 ? 'rapprochées de vos saisies' : 'rapprochée d’une saisie'}`,
  ].filter(Boolean)
  const restored =
    absorbed > 0
      ? absorbed > 1
        ? ` : ces ${absorbed} saisies seront remises comme saisies manuelles`
        : ' : cette saisie sera remise comme saisie manuelle'
      : ''
  const lost =
    edited > 0 ? ' Réimporter le fichier ne rendra pas les modifications.' : ''
  return `${deleted}, dont ${among.join(' et ')}${restored}.${lost}`
}

/** What the toast says once an import or a preview is removed. */
export function removedWords(result: {
  result: 'discarded' | 'undone'
  removedTransactions: number
  restoredManual: number
}): string {
  if (result.result !== 'undone') return 'Aperçu supprimé'
  const { removedTransactions: removed, restoredManual: restored } = result
  if (restored === 0) {
    return `Import annulé : ${plural(removed, 'opération supprimée', 'opérations supprimées')}`
  }
  return `Import annulé : ${plural(removed, 'supprimée')}, ${plural(restored, 'saisie remise', 'saisies remises')}`
}
