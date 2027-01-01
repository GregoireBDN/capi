/**
 * Merging a planned operation (« Prévu ») with the bank's own row: what the
 * window « À vérifier » and the operation's own sheet both show, on the web
 * and in the phone app. The bank's row stays, with its day, its amount and
 * its label; it takes what the planned one held.
 */
import { formatCents } from './money'
import { formatShortDay } from './period'

/** An operation as a line of the merge shows it (the API's). */
export interface MergeOperation {
  id: string
  name: string
  bookingDate: string
  amountCents: number
  categoryColor: string | null
  categoryIcon: string | null
}

/** Something the planned operation holds, as a person reads it (the API's). */
export interface MergeValue {
  text: string | null
  amountCents: number | null
  repaidCents: number | null
  direction: 'owed_to_me' | 'i_owe' | null
}

export type MergeField =
  | 'category'
  | 'note'
  | 'shares'
  | 'subscription'
  | 'envelope'
  | 'receipt'
  | 'one_off'

export interface MergeConflict {
  field: MergeField
  expected: readonly MergeValue[]
  bank: readonly MergeValue[]
}

/** Whose value is kept. */
export type MergeKeep = 'expected' | 'bank'
export type MergeChoices = Readonly<Partial<Record<MergeField, MergeKeep>>>

export const MERGE_WORDS = {
  merge: 'Fusionner',
  /** The key on the planned operation's own sheet. */
  withBank: 'Fusionner avec la banque',
  /** That key, while the sheet holds changes not saved yet. */
  saveFirst: 'Enregistre d’abord tes changements',
  which: 'Laquelle ?',
  preview: 'Deux en une',
  next: 'Continuer',
  done: 'Opérations fusionnées',
}

/** « Prévu · 8 nov. », « Banque · 9 nov. ». */
export const mergeNote = (side: MergeKeep, date: string) =>
  `${side === 'bank' ? 'Banque' : 'Prévu'} · ${formatShortDay(date)}`

export const MERGE_LABELS: Record<MergeField, string> = {
  category: 'Catégorie',
  note: 'Note',
  shares: 'Partage',
  subscription: 'Abonnement',
  envelope: 'Enveloppe',
  receipt: 'Reçu',
  one_off: 'Exceptionnelle',
}

export interface MergeFact {
  label: string
  value: string
}

const shareName = ({ text, direction }: MergeValue) =>
  direction === 'i_owe' ? `À rendre à ${text ?? '?'}` : `${text ?? '?'} te doit`

/** « 10,00 € », « 10,00 €, 4,00 € déjà rendus ». */
function shareAmount({ amountCents, repaidCents }: MergeValue): string {
  const amount = formatCents(amountCents ?? 0)
  return repaidCents
    ? `${amount}, ${formatCents(repaidCents)} déjà rendus`
    : amount
}

/** The lines of what the bank's row takes: one each, one per share or part. */
export function mergeFacts(
  takes: readonly { field: MergeField; values: readonly MergeValue[] }[],
): MergeFact[] {
  return takes.flatMap(({ field, values }) =>
    values.map((value): MergeFact => {
      if (field === 'shares')
        return { label: shareName(value), value: shareAmount(value) }
      // A split: each part's category and its amount.
      if (field === 'category' && value.amountCents !== null)
        return {
          label: value.text ?? 'Sans catégorie',
          value: formatCents(value.amountCents),
        }
      return { label: MERGE_LABELS[field], value: value.text ?? 'Oui' }
    }),
  )
}

/** One side of a conflict in a few words, for the key that keeps it. */
export function mergeSideText(
  field: MergeField,
  values: readonly MergeValue[],
  side: MergeKeep,
): string {
  const words = values.flatMap((value) => {
    if (value.text === null) return []
    return value.amountCents === null
      ? [value.text]
      : [`${value.text} ${formatCents(value.amountCents)}`]
  })
  if (words.length > 0) return words.join(', ')
  if (field === 'category') return 'Sans catégorie'
  return side === 'bank' ? 'Celui de la banque' : 'Celui du prévu'
}

/** The planned operation's values, until the other side is picked. */
export const firstChoices = (
  conflicts: readonly { field: MergeField }[],
): MergeChoices =>
  Object.fromEntries(conflicts.map(({ field }) => [field, 'expected']))

/** What the confirmation sends: one answer per conflict. */
export const mergeAnswers = <TField extends MergeField>(
  conflicts: readonly { field: TField }[],
  choices: MergeChoices,
): { field: TField; keep: MergeKeep }[] =>
  conflicts.map(({ field }) => ({ field, keep: choices[field] ?? 'expected' }))

/** Why the two cannot be merged, in place of the key. */
export const MERGE_BLOCKED: Record<'month_closed' | 'both_settled', string> = {
  month_closed: 'Le mois est clôturé : rouvre-le pour fusionner.',
  both_settled:
    'Les deux ont déjà un remboursement : retire-le d’une des deux.',
}

/** French message for a merge the server refused. */
export const mergeFailure = (status: number | null): string => {
  if (status === null || status === 0) return 'Pas de connexion, réessaie'
  if (status === 401) return 'Session expirée, reconnecte-toi'
  if (status === 404) return 'Cette opération n’existe plus'
  if (status === 409) return 'Une opération a changé, recommence'
  return 'Pas fusionné, réessaie'
}
