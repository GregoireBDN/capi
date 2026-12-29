/**
 * What a line of an import says (#433), in French, for the web and the
 * phone: why it may be a duplicate, why it cannot be read, and what the
 * file holds for each field of its correction.
 */
import { signedCents, splitSignedCents } from './amounts'
import type { AmountSign } from './amounts'
import { plural } from './plural'

/** What the rules read of an unreadable line. */
export interface ParseIssue {
  message: string
  cells: { field: string | null; value: string }[] | null
}

const REASON_PARTS: [RegExp, string][] = [
  [/^Same amount$/i, 'même montant'],
  [/^same day$/i, 'même jour'],
  [/^1 day apart$/i, '1 jour d’écart'],
  [/^(\d+) days apart$/i, '$1 jours d’écart'],
  [/^same merchant$/i, 'même marchand'],
  [/^similar label$/i, 'libellé proche'],
  [/^same balance$/i, 'même solde'],
]

/**
 * The API explains conflicts in English ("Same amount, same day, similar
 * label"); translate the known parts, drop the reason if one is unknown.
 */
export function conflictReasonFr(reason: string | null): string | null {
  if (!reason) return null
  const parts = reason.split(',').map((part) => part.trim())
  const translated = parts.map((part) => {
    const match = REASON_PARTS.find(([pattern]) => pattern.test(part))
    return match ? part.replace(match[0], match[1]) : null
  })
  if (translated.some((part) => part === null)) return null
  const text = translated.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const ISSUE_PARTS: [RegExp, string][] = [
  [/^Unterminated quoted field$/i, 'guillemet non fermé'],
  [/^Expected (\d+) fields, found (\d+)$/i, '$2 colonnes au lieu de $1'],
  [/^Invalid or missing date$/i, 'date invalide ou manquante'],
  [/^Invalid value date$/i, 'date de valeur invalide'],
  [/^Invalid balance$/i, 'solde invalide'],
  [/^Missing label$/i, 'libellé manquant'],
  [/^Both debit and credit are filled$/i, 'débit et crédit tous deux remplis'],
  [/^Neither debit nor credit is filled$/i, 'ni débit ni crédit'],
  [/^Invalid debit amount$/i, 'montant au débit invalide'],
  [/^Invalid credit amount$/i, 'montant au crédit invalide'],
  [/^Negative credit amount$/i, 'montant au crédit négatif'],
  [/^Invalid amount$/i, 'montant invalide'],
  [/^Missing amount$/i, 'montant manquant'],
  [/^Not in euros$/i, 'pas en euros'],
  [/^Unrecognised category$/i, 'opération d’un type inconnu'],
  [
    /^A delivery of securities with an amount$/i,
    'livraison de titres avec un montant',
  ],
  [
    /^Amount sign does not match the type$/i,
    'montant à l’envers de l’achat ou de la vente',
  ],
  [/^Unknown status$/i, 'opération que la banque n’a pas confirmée'],
]

/** French text for a parse issue ("Invalid balance; Missing label"). */
export function parseIssueFr(message: string): string {
  const parts = message.split(';').map((part) => part.trim())
  const translated = parts.map((part) => {
    const match = ISSUE_PARTS.find(([pattern]) => pattern.test(part))
    return match ? part.replace(match[0], match[1]) : null
  })
  if (translated.some((part) => part === null)) return 'ligne illisible'
  const text = translated.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const ISSUE_FIELDS: [RegExp, string[]][] = [
  [/^Invalid or missing date$/i, ['date']],
  [/^Invalid value date$/i, ['valueDate']],
  [/^Invalid balance$/i, ['balance']],
  [/^Missing label$/i, ['label']],
  [
    /^(Both debit and credit are filled|Neither debit nor credit is filled)$/i,
    ['debit', 'credit'],
  ],
  [/^Invalid debit amount$/i, ['debit']],
  [/^(Invalid|Negative) credit amount$/i, ['credit']],
  [/^(Invalid|Missing) amount$/i, ['amount']],
]

/**
 * The fields a parse issue blames ("Invalid balance; Missing label" →
 * balance, label): their cells are shown in red (#433).
 */
function issueFields(message: string): Set<string> {
  const fields = new Set<string>()
  for (const part of message.split(';').map((p) => p.trim())) {
    const match = ISSUE_FIELDS.find(([pattern]) => pattern.test(part))
    match?.[1].forEach((field) => fields.add(field))
  }
  return fields
}

/** A piece of an issue sentence: text, or a value from the file (mono). */
export type SentencePart = string | { value: string }

type Cells = NonNullable<ParseIssue['cells']>

function cellOf(cells: Cells, field: string): string {
  return cells.find((cell) => cell.field === field)?.value.trim() ?? ''
}

function sentenceFor(part: string, cells: Cells): SentencePart[] | null {
  const value = (field: string) => cellOf(cells, field)
  /** `[before, after]` around the file's value, or `missing` without one. */
  const withValue = (
    field: string,
    around: readonly [before: string, after: string],
    missing: string,
  ): SentencePart[] => {
    const v = value(field)
    return v ? [around[0], { value: v }, around[1]] : [missing]
  }
  if (/^Invalid or missing date$/i.test(part)) {
    return withValue(
      'date',
      ['La date ', ' n’existe pas.'],
      'La date est manquante.',
    )
  }
  if (/^Invalid value date$/i.test(part)) {
    return withValue(
      'valueDate',
      ['La date de valeur ', ' n’est pas valide.'],
      'La date de valeur est manquante.',
    )
  }
  if (/^Invalid balance$/i.test(part)) {
    return withValue(
      'balance',
      ['Le solde ', ' n’est pas un montant.'],
      'Le solde est illisible.',
    )
  }
  if (/^Missing label$/i.test(part)) return ['Le libellé est vide.']
  if (/^Both debit and credit are filled$/i.test(part)) {
    return [
      'Débit ',
      { value: value('debit') },
      ' et crédit ',
      { value: value('credit') },
      ' sont remplis tous les deux : lequel garder ?',
    ]
  }
  if (/^Neither debit nor credit is filled$/i.test(part)) {
    return ['Ni débit ni crédit : indiquez le montant.']
  }
  if (/^Negative credit amount$/i.test(part)) {
    return withValue(
      'credit',
      ['Le crédit ', ' est négatif.'],
      'Le montant est manquant.',
    )
  }
  const amountField = /^Invalid debit amount$/i.test(part)
    ? 'debit'
    : /^Invalid credit amount$/i.test(part)
      ? 'credit'
      : /^(Invalid|Missing) amount$/i.test(part)
        ? 'amount'
        : null
  if (amountField) {
    return withValue(
      amountField,
      ['Le montant ', ' n’est pas lisible.'],
      'Le montant est manquant.',
    )
  }
  return null
}

/**
 * The title of an unreadable line (#433): one plain sentence per problem,
 * naming the value the file holds (« La date 31/11/2026 n’existe pas. »).
 * A line not split into columns, or a problem without a sentence, falls back
 * to the translated message.
 */
export function issueSentence(
  issue: Pick<ParseIssue, 'message' | 'cells'>,
): SentencePart[] {
  const fallback = [`${parseIssueFr(issue.message)}.`]
  if (!issue.cells) return fallback
  const parts: SentencePart[] = []
  for (const part of issue.message.split(';').map((p) => p.trim())) {
    const sentence = sentenceFor(part, issue.cells)
    if (!sentence) return fallback
    if (parts.length > 0) parts.push(' ')
    parts.push(...sentence)
  }
  return parts.length > 0 ? parts : fallback
}

/** The form fields an unreadable line's file values go under (#433). */
export type FixField = 'date' | 'amount' | 'label' | 'balance'

export interface FileValues {
  values: Partial<Record<FixField, string>>
  /** The fields the error blames, shown in red. */
  bad: Set<FixField>
}

const FIX_FIELD: Record<string, FixField | undefined> = {
  date: 'date',
  amount: 'amount',
  debit: 'amount',
  credit: 'amount',
  label: 'label',
  balance: 'balance',
}

/**
 * What the file holds for each field of the fix form (#433): the date, the
 * amount (debit, credit or amount; « -5,00 / 5,00 » when both are filled),
 * the label and the balance. Null when the line was not split into columns.
 */
export function fileValuesOf(
  issue: Pick<ParseIssue, 'message' | 'cells'>,
): FileValues | null {
  if (!issue.cells) return null
  const cell = (field: string) => cellOf(issue.cells!, field)
  const amounts = [cell('debit'), cell('credit'), cell('amount')].filter(
    (v) => v !== '',
  )
  const values: FileValues['values'] = {}
  if (cell('date')) values.date = cell('date')
  if (amounts.length > 0) values.amount = amounts.join(' / ')
  if (cell('label')) values.label = cell('label')
  if (cell('balance')) values.balance = cell('balance')
  const bad = new Set<FixField>()
  for (const field of issueFields(issue.message)) {
    const fix = FIX_FIELD[field]
    if (fix) bad.add(fix)
  }
  return { values, bad }
}

/** The values a line starts from: what the file gave, or what was typed. */
export interface LineValues {
  bookingDate: string | null
  valueDate: string | null
  amountCents: number | null
  balanceAfterCents: number | null
  rawLabel: string | null
}

/** An amount as it is typed: unsigned text and its sign beside it. */
export interface SignedText {
  amount: string
  sign: AmountSign
}

/** A line as it is typed by hand (#433). */
export interface LineFixDraft {
  /** `YYYY-MM-DD`, or empty. */
  date: string
  label: string
  amount: SignedText
  /** Empty: the line has no balance. */
  balance: SignedText
}

/** What `PUT /imports/:id/lines/:lineNumber` takes. */
export interface LineFixBody {
  bookingDate: string
  valueDate: string | null
  amountCents: number
  balanceAfterCents: number | null
  rawLabel: string
}

/** Longest label (mirrors the API's `FIXED_LABEL_MAX`). */
export const FIXED_LABEL_MAX = 500

const signedText = (cents: number | null, emptySign: AmountSign): SignedText =>
  cents === null ? { amount: '', sign: emptySign } : splitSignedCents(cents)

/**
 * What the form starts from: the values read from the file or typed before.
 * An amount still to type is money out, a balance money in.
 */
export function startLineFix(initial: LineValues | null): LineFixDraft {
  return {
    date: initial?.bookingDate ?? '',
    label: initial?.rawLabel ?? '',
    amount: signedText(initial?.amountCents ?? null, 'out'),
    balance: signedText(initial?.balanceAfterCents ?? null, 'in'),
  }
}

/** What each required field lacks, in French; null where it is fine. */
export function lineFixErrors(draft: LineFixDraft) {
  const cents = signedCents(draft.amount.amount, draft.amount.sign)
  return {
    date: draft.date === '' ? 'Indiquez la date.' : null,
    amount:
      draft.amount.amount === '' || cents === null
        ? 'Indiquez le montant.'
        : null,
    label: draft.label.trim() === '' ? 'Indiquez le libellé.' : null,
  }
}

/**
 * What is sent for a line typed by hand: signed integer cents, the label
 * trimmed, the value date the file gave kept, no balance when none is
 * typed. Null while a required field lacks.
 */
export function lineFixBody(
  draft: LineFixDraft,
  initial: LineValues | null,
): LineFixBody | null {
  if (Object.values(lineFixErrors(draft)).some((error) => error !== null)) {
    return null
  }
  const { amount, balance } = draft
  return {
    bookingDate: draft.date,
    valueDate: initial?.valueDate ?? null,
    amountCents: signedCents(amount.amount, amount.sign)!,
    balanceAfterCents:
      balance.amount === '' ? null : signedCents(balance.amount, balance.sign),
    rawLabel: draft.label.trim(),
  }
}

/**
 * What a connected bank's read left out, in a few words: an operation the
 * bank has not confirmed yet « en attente », anything else « non lue ».
 * Nothing is typed for it: the next update brings it back.
 */
export function bankWaitingTitle(issues: readonly ParseIssue[]): string {
  const unconfirmed = issues.every((issue) =>
    /^Unknown status$/i.test(issue.message),
  )
  return unconfirmed
    ? plural(issues.length, 'opération en attente', 'opérations en attente')
    : plural(issues.length, 'opération non lue', 'opérations non lues')
}

/** Under it. */
export const BANK_WAITING_NOTE = 'Reviendra plus tard'

/** « ligne 1 », « 3 lignes de titres… »: lines left out, not columns (#1653). */
const LINES_NAME = /^(\d+ )?lignes? /

/** The title over what a file's format does not read: columns, or lines too. */
export function ignoredTitle(names: readonly string[]): string {
  const many = names.length > 1
  if (!names.some((name) => LINES_NAME.test(name))) {
    return many ? `${names.length} colonnes ignorées` : '1 colonne ignorée'
  }
  return 'Pas importé de ce fichier'
}
