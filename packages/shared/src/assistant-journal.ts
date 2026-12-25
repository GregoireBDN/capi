import { DAY_MS } from './durations'
import { plural } from './plural'
import { ASSISTANTS, assistantOfHost } from './assistants'

/** What an assistant did, as the API lists it: never a label or an amount. */
export interface JournalEntry {
  id: string
  createdAt: string
  subject:
    | 'transactions'
    | 'rules'
    | 'subscriptions'
    | 'accounts'
    | 'envelopes'
    | 'imports'
    | 'months'
    | 'budgets'
    | 'owed'
    | 'payslips'
    | 'documents'
    | 'savings'
  verb:
    | 'added'
    | 'changed'
    | 'categorized'
    | 'split'
    | 'confirmed'
    | 'detected'
    | 'valued'
    | 'topped_up'
    | 'attached'
    | 'previewed'
    | 'committed'
    | 'closed'
    | 'reviewed'
    | 'shared'
    | 'repaid'
    | 'forgiven'
    | 'filed'
  /** How many rows it touched. */
  rowCount: number
  /** Ids of the rows touched, of `subject`'s kind. */
  rowIds: string[]
  /** A month review's month. */
  month: string | null
  access: {
    kind: 'token' | 'app'
    id: string
    name: string
    host?: string | null
  }
}
export type JournalSubject = JournalEntry['subject']
type Subject = JournalSubject
type Verb = JournalEntry['verb']

/** Each kind of row's colour, a chart colour by its number. */
export const JOURNAL_CHARTS: Record<Subject, 1 | 2 | 3 | 4 | 5 | 6 | 7> = {
  transactions: 1,
  rules: 7,
  subscriptions: 4,
  accounts: 2,
  envelopes: 2,
  imports: 1,
  months: 5,
  budgets: 3,
  owed: 6,
  payslips: 3,
  documents: 7,
  savings: 2,
}

/** `1 opération classée`, `12 opérations classées`. */
const count = (n: number, [one, many]: [string, string], done: string) =>
  `${plural(n, one, many)} ${n > 1 ? `${done}s` : done}`

const OPERATION: [string, string] = ['opération', 'opérations']

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `novembre`, from a month review's `2026-11`. */
function monthOf(entry: JournalEntry): string {
  return entry.month
    ? monthName.format(new Date(`${entry.month}-01T00:00:00Z`))
    : 'un mois'
}

const capitalised = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

type Title = (entry: JournalEntry) => string

/** What each kind of row says, by what was done to it (`*`: anything else). */
const TITLES: Record<Subject, Partial<Record<Verb | '*', Title>>> = {
  transactions: {
    added: (e) => count(e.rowCount, OPERATION, 'ajoutée'),
    categorized: (e) => count(e.rowCount, OPERATION, 'classée'),
    split: (e) => count(e.rowCount, OPERATION, 'découpée'),
    shared: (e) => count(e.rowCount, OPERATION, 'partagée'),
    '*': (e) => count(e.rowCount, OPERATION, 'modifiée'),
  },
  rules: {
    added: (e) => count(e.rowCount, ['règle', 'règles'], 'créée'),
    '*': (e) => count(e.rowCount, ['règle', 'règles'], 'modifiée'),
  },
  subscriptions: {
    confirmed: (e) =>
      count(e.rowCount, ['abonnement', 'abonnements'], 'confirmé'),
    detected: () => 'Abonnements recherchés',
    shared: () => 'Abonnement partagé',
    '*': () => 'Abonnement modifié',
  },
  accounts: { '*': () => 'Valeur d’un compte mise à jour' },
  envelopes: {
    added: () => 'Enveloppe créée',
    topped_up: () => 'Enveloppe alimentée',
    attached: () => 'Dépense mise dans une enveloppe',
    '*': () => 'Enveloppe modifiée',
  },
  imports: {
    committed: (e) => count(e.rowCount, OPERATION, 'importée'),
    '*': () => 'Relevé lu',
  },
  months: {
    closed: (e) => `${capitalised(monthOf(e))} clôturé`,
    '*': (e) => `Bilan de ${monthOf(e)} complété`,
  },
  budgets: { '*': () => 'Budget modifié' },
  owed: {
    repaid: (e) =>
      count(e.rowCount, ['remboursement', 'remboursements'], 'relié'),
    forgiven: () => 'Dette laissée',
    '*': () => 'Charge partagée',
  },
  payslips: { '*': () => 'Fiche de paie ajoutée' },
  documents: { '*': () => 'Document rangé' },
  savings: { '*': () => 'Objectif d’épargne modifié' },
}

/** What it did, in a few words: « 12 opérations classées ». */
export function journalTitle(entry: JournalEntry): string {
  const titles = TITLES[entry.subject]
  const title = titles[entry.verb] ?? titles['*']
  return title ? title(entry) : ''
}

/** « Claude », « ChatGPT », or the key's own name (« Script budget »). */
export function journalAuthor(entry: JournalEntry): string {
  const { access } = entry
  const byHost = access.host ? assistantOfHost(access.host) : undefined
  const assistant =
    ASSISTANTS.find((one) => one.id === byHost) ??
    ASSISTANTS.find((one) => one.keyName?.test(access.name))
  return assistant?.name ?? access.name
}

const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
})
const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Paris',
})

/** `08:12`, Paris time. */
export const journalTime = (iso: string) => timeFormat.format(new Date(iso))

/** The Paris day of an instant, `2026-12-13`. */
const parisDay = (date: Date) => dayKeyFormat.format(date)

/** The Paris day an entry was written. */
export const journalDayOf = (iso: string) => parisDay(new Date(iso))

/** « Aujourd’hui », « Hier », « Mercredi 10 décembre ». */
export function journalDayLabel(day: string, now: Date): string {
  const today = parisDay(now)
  const yesterday = parisDay(new Date(now.getTime() - DAY_MS))
  if (day === today) return 'Aujourd’hui'
  if (day === yesterday) return 'Hier'
  return capitalised(dayFormat.format(new Date(`${day}T12:00:00Z`)))
}

export interface JournalDay {
  day: string
  entries: JournalEntry[]
}

/** Entries (newest first) grouped by their Paris day, newest day first. */
export function journalDays(entries: readonly JournalEntry[]): JournalDay[] {
  const days: JournalDay[] = []
  for (const entry of entries) {
    const day = journalDayOf(entry.createdAt)
    const last = days.at(-1)
    if (last?.day === day) last.entries.push(entry)
    else days.push({ day, entries: [entry] })
  }
  return days
}

/** Where a tap goes: the rows it touched, or their page. */
export type JournalTarget =
  | { kind: 'transactions'; ids: string[] }
  | { kind: 'page'; to: string; search?: Record<string, string> }
  | null

/** The page of each kind of row, when a tap does not open the rows. */
const PAGES: Record<Subject, (entry: JournalEntry) => JournalTarget> = {
  transactions: (e) =>
    e.rowIds.length > 0
      ? { kind: 'transactions', ids: e.rowIds }
      : { kind: 'page', to: '/transactions' },
  rules: () => ({ kind: 'page', to: '/rules' }),
  subscriptions: () => ({ kind: 'page', to: '/subscriptions' }),
  accounts: (e) =>
    e.rowIds[0] ? { kind: 'page', to: `/accounts/${e.rowIds[0]}` } : null,
  envelopes: (e) =>
    e.rowIds[0] ? { kind: 'page', to: `/envelopes/${e.rowIds[0]}` } : null,
  imports: () => ({ kind: 'page', to: '/import' }),
  months: (e) =>
    e.month
      ? { kind: 'page', to: '/month-review', search: { month: e.month } }
      : { kind: 'page', to: '/month-review' },
  budgets: () => ({ kind: 'page', to: '/budget' }),
  owed: () => ({ kind: 'page', to: '/owed' }),
  payslips: () => ({ kind: 'page', to: '/salary' }),
  documents: () => ({ kind: 'page', to: '/documents' }),
  savings: () => ({ kind: 'page', to: '/savings' }),
}

export function journalTarget(entry: JournalEntry): JournalTarget {
  return PAGES[entry.subject](entry)
}

const WEEK_DAYS = 7

/** « 5 cette semaine », « Rien cette semaine »: whole on a 320px phone. */
export function journalWeekLine(
  entries: readonly JournalEntry[],
  now: Date,
): string {
  const week = entries.filter(
    (entry) => now.getTime() - Date.parse(entry.createdAt) < WEEK_DAYS * DAY_MS,
  ).length
  return week === 0 ? 'Rien cette semaine' : `${week} cette semaine`
}
