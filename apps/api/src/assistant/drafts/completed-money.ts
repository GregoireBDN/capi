import type { Reading } from '../reading/read'
import type { Draft } from './draft'
import { cleanName } from './envelope-name'
import { isSharing, readFraction, readLabel } from './money-said'
import { readWay, saysAll } from './repayment.drafts'
import { isOnlyFiller, type Said, takeAmount } from './said'

/** What is said next of an operation, a sharing, a repayment (#1929). */

const QUESTION =
  /^(?:et )?(?:combien|quel\w*|quand|qui|ou|pourquoi|comment|est ce|qu est ce|montre|affiche|liste|ouvre|cree|ajoute)\b|\?\s*$/
/** « Plutôt en loisirs », « mets-la hier »: about what is prepared. */
const CORRECTS =
  /^(?:non|plutot|finalement|en fait|c est|c etait|mets|met|passe|change|sur|avec|dans|en)\b/
const RENAMES =
  /^(?:plutot )?(?:appel\w+|nomm\w+|renomm\w+) (?:la|le|l) ?(?:en )?/
/** « Carrefour du 5 novembre ». */
const ONE_OF_THEM = /\bdu \d{1,2}(?:er)? [a-z]/
const WHO_LEADS = /^(?:c est |plutot )?(?:avec |a |pour )?/
/** Someone's name, no sentence. */
const PERSON = /^\p{L}[\p{L}'’ -]{0,58}$/u
const PERSON_WORDS = 3

interface Context {
  readonly heard: Reading
  readonly today: string
}
type Change = Partial<Draft> | null
type Reader = (said: Said, draft: Draft, context: Context) => Change

const anAmount = (said: Said): number | null => {
  // « 30 % » is a part, never 30 €.
  if (said.says(/%/)) return null
  const { cents, rest } = takeAmount(said, true)
  return cents !== null && isOnlyFiller(rest) ? cents : null
}

/** Their part, in euros or as a fraction. */
function partSaid(said: Said): Change {
  const partBps = readFraction(said)
  if (partBps !== null) return { partBps, partCents: null }
  const cents = anAmount(
    said.without(/\b(?:pour|a) (?:lui|elle)\b|\bsa part\b/),
  )
  return cents === null ? null : { partCents: cents, partBps: null }
}

function personSaid(said: Said, draft: Draft, { heard }: Context): Change {
  const { personId } = heard.details
  if (personId) return { personId, personName: null }
  if (draft.kind === 'repayment') return null
  const name = cleanName(said.without(WHO_LEADS))
  return name && PERSON.test(name) && name.split(' ').length <= PERSON_WORDS
    ? { personName: name, personId: null }
    : null
}

function daySaid(_: Said, __: Draft, { heard, today }: Context): Change {
  const { period } = heard.details
  return period?.unit === 'day' && period.from <= today
    ? { date: period.from }
    : null
}

const ofKind = (draft: Draft, { heard }: Context): Change =>
  heard.details.categoryId ? { categoryId: heard.details.categoryId } : null

/** What answers each thing that is asked. */
const ANSWERED: Partial<Record<NonNullable<Draft['asks']>, Reader>> = {
  amount: (said, draft) => {
    if (draft.kind === 'repayment' && saysAll(said))
      return { isAll: true, amountCents: null }
    // The whole is known already: it is their part that is asked.
    if (draft.kind === 'share' || draft.amountCents !== null)
      return partSaid(said)
    const amountCents = anAmount(said)
    return amountCents === null ? null : { amountCents }
  },
  category: (_, draft, context) => ofKind(draft, context),
  day: daySaid,
  person: personSaid,
  // Looked for again in what was just said.
  operation: () => ({ transactionId: null }),
  way: (said) => {
    const byTransfer = readWay(said)
    if (byTransfer !== null) return { byTransfer }
    if (said.says(/^oui\b/)) return { byTransfer: true }
    return said.says(/^non\b/) ? { byTransfer: false } : null
  },
}

/** « Partage avec Léa », of an operation that was not. */
function sharedSaid(said: Said, draft: Draft, { heard }: Context): Change {
  if (!isSharing(said)) return null
  const { personId } = heard.details
  return {
    isShared: true,
    personId: personId ?? draft.personId,
    partBps: readFraction(said) ?? draft.partBps,
  }
}

/** The day alone, or what follows « plutôt ». */
function otherwiseSaid(said: Said, draft: Draft, context: Context): Change {
  const { details } = context.heard
  const day = daySaid(said, draft, context)
  if (!said.says(CORRECTS) && !(day && isShort(said))) return null
  const person =
    draft.isShared && details.personId ? { personId: details.personId } : null
  const change = {
    ...day,
    ...ofKind(draft, context),
    ...(details.accountId && { accountId: details.accountId }),
    ...person,
    ...(details.amount !== null && { amountCents: details.amount }),
  }
  return Object.keys(change).length > 0 ? change : null
}
const isShort = (said: Said) => said.plain.split(' ').length <= PERSON_WORDS

function operationChanged(said: Said, draft: Draft, context: Context): Change {
  if (said.says(RENAMES)) {
    const name = readLabel(said.without(RENAMES).text)
    return name ? { name } : null
  }
  const shared = sharedSaid(said, draft, context)
  if (shared) return shared
  const amountCents = anAmount(said)
  if (amountCents !== null) return { amountCents }
  return (
    (draft.isShared ? partSaid(said) : null) ??
    otherwiseSaid(said, draft, context)
  )
}

function shareChanged(said: Said, _: Draft, { heard }: Context): Change {
  const { personId, period } = heard.details
  if (said.says(ONE_OF_THEM) && period?.unit === 'day')
    return { transactionId: null, amountCents: null }
  const part = partSaid(said)
  if (part) return { ...part, ...(personId && { personId }) }
  return personId && (said.says(CORRECTS) || isShort(said))
    ? { personId, personName: null }
    : null
}

function repaymentChanged(said: Said, draft: Draft, context: Context): Change {
  if (saysAll(said)) return { isAll: true, amountCents: null }
  const amountCents = anAmount(said)
  if (amountCents !== null) return { amountCents, isAll: false }
  const byTransfer = readWay(said)
  if (byTransfer !== null) return { byTransfer }
  if (!said.says(CORRECTS)) return null
  const { personId } = context.heard.details
  return personId ? { personId } : daySaid(said, draft, context)
}

const CHANGED: Partial<Record<Draft['kind'], Reader>> = {
  operation: operationChanged,
  share: shareChanged,
  repayment: repaymentChanged,
}

/** An operation, a sharing or a repayment: not a budget, nor an envelope. */
export const isOfMoney = ({ kind }: Draft): boolean => kind in CHANGED

/**
 * The draft with what the message says of it; `null` when it is about
 * something else.
 */
export function completedMoney(
  said: Said,
  draft: Draft,
  context: Context,
): Draft | null {
  if (said.says(QUESTION)) return null
  const readers = [
    draft.asks && ANSWERED[draft.asks],
    // « Plutôt 15 € », also while something else is asked.
    draft.asks !== 'operation' && CHANGED[draft.kind],
  ]
  for (const read of readers) {
    const change = read ? read(said, draft, context) : null
    if (change) return { ...draft, ...change }
  }
  return null
}
