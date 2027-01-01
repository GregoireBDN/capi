import type { KnownNames } from '../reading/details'
import type { Reading } from '../reading/read'
import { completedMoney, isOfMoney } from './completed-money'
import type { Draft } from './draft'
import { takeDue, takeStart } from './due'
import { cleanName } from './envelope-name'
import { isOnlyFiller, Said, takeAmount } from './said'

/** « Annule », « laisse tomber »: nothing was saved anyway. */
const DROPS =
  /^(?:non(?: merci)?|stop|rien|(?:non )?(?:annul\w+|laisse tomber|oublie\w*|abandonn\w+|finalement non)\b.*)$/
/** « Combien », « montre »: another question, no answer to the one asked. */
const ASKS =
  /^(?:et )?(?:combien|quel\w*|quand|qui|ou|pourquoi|comment|est ce|qu est ce|montre|affiche|liste|ouvre|ajoute|cree|mets|met|partage)\b|\?\s*$/
const RENAMES = /^(?:plutot )?(?:appel\w+|nomm\w+|renomm\w+) (?:la|le) (?:en )?/
const AS_USUAL = /\b(?:comme )?(?:d habitude|habituel\w*)\b/
/** « Je ne sais pas »: an envelope may have no target. */
const NO_AMOUNT =
  /\b(?:sais pas|aucune idee|pas encore|on verra|sans (?:montant|objectif|but)|pas (?:de|d) (?:montant|objectif)|peu importe)\b/

interface Context {
  /** The same message read as a question of its own. */
  readonly heard: Reading
  readonly known: KnownNames
  readonly today: string
}

/** What a message changes in a draft, and what it says besides. */
interface Change {
  readonly said: Partial<Draft>
  readonly rest: Said
}

const nothing = (rest: Said): Change => ({ said: {}, rest })

function amountSaid(from: Said, draft: Draft): Change {
  if (draft.kind === 'envelope' && draft.asks === 'amount')
    if (from.says(NO_AMOUNT))
      return {
        said: { noAmount: true, amountCents: null, isMonthly: false },
        rest: from.without(/.*/),
      }
  const { cents, isMonthly, rest } = takeAmount(
    from,
    draft.asks === 'amount' || draft.asks === null,
  )
  if (cents === null) return nothing(from)
  return {
    said: {
      amountCents: cents,
      isMonthly: isMonthly && draft.kind === 'envelope',
      noAmount: false,
    },
    rest,
  }
}

function daysSaid(from: Said, draft: Draft, today: string): Change {
  if (draft.kind === 'budget') {
    const start = takeStart(from, today)
    return start
      ? { said: { from: start.month }, rest: start.rest }
      : nothing(from)
  }
  if (draft.kind !== 'envelope') return nothing(from)
  const due = takeDue(from, today, draft.asks === 'due')
  return due
    ? {
        said: { dueDate: due.date, noDueDate: due.date === null },
        rest: due.rest,
      }
    : nothing(from)
}

/** The category or the envelope that was asked for, by its name. */
function nameSaid(draft: Draft, { heard: { details } }: Context) {
  if (draft.asks === 'category' && details.categoryId)
    return { categoryId: details.categoryId }
  if (draft.asks === 'envelope' && details.envelopeId)
    return { envelopeId: details.envelopeId }
  return null
}

/** « Appelle-la Tokyo »; undefined when nothing is renamed. */
function renamed(said: Said, draft: Draft): Draft | null | undefined {
  if (draft.kind !== 'envelope' || !said.says(RENAMES)) return undefined
  const name = cleanName(said.without(RENAMES))
  return name ? { ...draft, name } : null
}

/** Its days and its amount, and what is left once they are taken out. */
function withFigures(said: Said, draft: Draft, today: string): Change {
  const days = daysSaid(said, draft, today)
  const amount = amountSaid(days.rest, draft)
  return { said: { ...days.said, ...amount.said }, rest: amount.rest }
}

/**
 * The draft with what a message adds to it or changes in it: « 2 000 € »,
 * « cet été », « plutôt 400 »; `null` when the message is about something
 * else, which is then answered as if there had been no draft.
 */
export function completed(
  message: string,
  draft: Draft,
  context: Context,
): Draft | 'dropped' | null {
  const said = Said.of(message)
  if (!isOfMoney(draft)) return completedGoal(message, draft, context)
  return said.says(DROPS) ? 'dropped' : completedMoney(said, draft, context)
}

/** A budget, an envelope, or money put in one. */
function completedGoal(
  message: string,
  draft: Draft,
  context: Context,
): Draft | 'dropped' | null {
  const said = Said.of(message)
  const other = renamed(said, draft)
  if (other !== undefined) return other
  const isQuestion = said.says(ASKS)
  const named = isQuestion ? null : nameSaid(draft, context)
  if (named) return { ...draft, ...named }
  // The answer knows what is usual, not this message.
  if (draft.kind === 'budget' && draft.asks === 'amount' && isAsUsual(message))
    return draft

  const change = withFigures(said, draft, context.today)
  const isDropped = said.says(DROPS)
  if (draft.asks === 'name' && !isQuestion) {
    const name = isDropped ? null : cleanName(change.rest)
    return name ? { ...draft, ...change.said, name } : 'dropped'
  }
  if (Object.keys(change.said).length === 0) return isDropped ? 'dropped' : null
  return isOnlyFiller(change.rest) ? { ...draft, ...change.said } : null
}

/** « Comme d’habitude », to « Combien par mois ? ». */
export const isAsUsual = (message: string): boolean =>
  Said.of(message).says(AS_USUAL)
