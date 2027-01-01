import type { KnownNames } from '../reading/details'
import type { Reading } from '../reading/read'
import { endSaid } from './cancellation.drafts'
import type { Draft } from './draft'
import { cleanName } from './envelope-name'
import { kmSaid } from './km-said'
import { isSharing, readFraction, readLabel, saysEach } from './money-said'
import { NOBODY, peopleChanged, peopleSaid } from './people-said'
import { readWay, saysAll } from './repayment.drafts'
import { isOnlyFiller, Said, takeAmount } from './said'

/** What is said next of what is prepared (#1929, #1936), a budget and an envelope apart. */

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
  readonly known: KnownNames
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

/** Whose it is, said with its amount. */
const WHOSE =
  /\b(?:pour|a) (?:lui|elle|eux|moi)\b|\b(?:sa|leur|ma) part\b|\bchacune?\b/
/** Their part, in euros or as a fraction. */
function partSaid(said: Said): Change {
  const isEach = saysEach(said)
  const partBps = readFraction(said)
  if (partBps !== null) return { partBps, partCents: null, isEach }
  const cents = anAmount(said.without(WHOSE).without(WHOSE))
  return cents === null ? null : { partCents: cents, partBps: null, isEach }
}

/** « Et Hugo aussi », « sans Hugo ». */
const ADDS = /^(?:et|ajoute)\b|\b(?:aussi|en plus)\b/
const DROPS = /\bsans\b|^(?:pas|plus|enleve|retire)\b/

/** Everyone the message names, over who was there. */
function peopleSaidOf(said: Said, draft: Draft, context: Context): Change {
  const { heard, known } = context
  const people = peopleSaid({
    question: said.text,
    details: heard.details,
    known,
  })
  if (!people.personId) return null
  return peopleChanged(draft, people, {
    adds: said.says(ADDS),
    drops: said.says(DROPS),
  })
}

/** One person alone: who repaid, who paid, whose car it is. */
const ALONE: ReadonlySet<Draft['kind']> = new Set(['repayment', 'trip', 'debt'])
/** Nobody is created by a repayment nor a trip. */
const KNOWN_ONLY: ReadonlySet<Draft['kind']> = new Set(['repayment', 'trip'])

function personSaid(said: Said, draft: Draft, context: Context): Change {
  const { details } = context.heard
  const people = ALONE.has(draft.kind)
    ? details.personId && { personId: details.personId, personName: null }
    : peopleSaidOf(said, { ...draft, ...NOBODY }, context)
  if (people) return people
  if (KNOWN_ONLY.has(draft.kind)) return null
  const name = cleanName(said.without(WHO_LEADS))
  if (!name || !PERSON.test(name) || name.split(' ').length > PERSON_WORDS)
    return null
  // Two contacts of that name: it is asked again, never a third one.
  const first = Said.of(name).plain.split(' ')[0]
  const isKnown = context.known.people.some(
    (one) => Said.of(one.name).plain.split(' ')[0] === first,
  )
  return isKnown ? { ...NOBODY } : { ...NOBODY, personName: name }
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
  km: (said) => {
    const km = kmSaid(said.text, true)
    return km === null ? null : { km }
  },
  // Looked for by their names in what was just said, like an operation.
  subscription: () => ({ itemId: null }),
  habit: () => ({ habitId: null }),
  car: () => ({ carId: null }),
  account: (_, __, { heard }) => ({ accountId: heard.details.accountId }),
}

/** « Partage avec Léa », of an operation that was not. */
function sharedSaid(said: Said, draft: Draft, context: Context): Change {
  if (!isSharing(said)) return null
  const partBps = readFraction(said)
  return {
    isShared: true,
    ...(draft.kind === 'debt' ? null : peopleSaidOf(said, draft, context)),
    ...(partBps !== null && {
      partBps,
      partCents: null,
      isEach: saysEach(said),
    }),
  }
}

/** The day alone, or what follows « plutôt ». */
function otherwiseSaid(said: Said, draft: Draft, context: Context): Change {
  const { details } = context.heard
  const day = daySaid(said, draft, context)
  if (!said.says(CORRECTS) && !(day && isShort(said))) return null
  const person = draft.isShared ? personNamed(said, draft, context) : null
  const change = {
    ...day,
    ...ofKind(draft, context),
    ...(details.accountId && { accountId: details.accountId }),
    ...person,
    ...(details.amount !== null && { amountCents: details.amount }),
  }
  return Object.keys(change).length > 0 ? change : null
}

/** « Plutôt avec Léa », of what is shared, or what someone paid. */
function personNamed(said: Said, draft: Draft, context: Context): Change {
  const { personId } = context.heard.details
  if (draft.kind === 'debt') return personId ? { personId } : null
  return peopleSaidOf(said, draft, context)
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
  const isOfThem = draft.isShared && (said.says(ADDS) || said.says(DROPS))
  return (
    (draft.isShared ? partSaid(said) : null) ??
    (isOfThem ? personNamed(said, draft, context) : null) ??
    otherwiseSaid(said, draft, context)
  )
}

function shareChanged(said: Said, draft: Draft, context: Context): Change {
  const { period } = context.heard.details
  if (said.says(ONE_OF_THEM) && period?.unit === 'day')
    return { transactionId: null, amountCents: null }
  const part = partSaid(said)
  const people = peopleSaidOf(said, draft, context)
  if (part) return { ...part, ...people }
  const isOfThem = [CORRECTS, ADDS, DROPS].some((words) => said.says(words))
  return isOfThem || isShort(said) ? people : null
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

/** « Plutôt aujourd’hui », « après l’échéance », « plutôt Spotify ». */
function cancellationChanged(
  said: Said,
  _: Draft,
  { heard, today }: Context,
): Change {
  const dueDate = endSaid(said, today)
  if (dueDate !== undefined) return { dueDate }
  return heard.details.sought && said.says(CORRECTS)
    ? { itemId: null, dueDate: null }
    : null
}

/** « Plutôt en courses », or another of the operations offered. */
function filingChanged(said: Said, draft: Draft, context: Context): Change {
  const { period, sought } = context.heard.details
  if (said.says(ONE_OF_THEM) && period?.unit === 'day')
    return { transactionId: null }
  // « Mets Amazon en courses »: another one, read from the start.
  if (sought) return null
  return said.says(CORRECTS) || isShort(said) ? ofKind(draft, context) : null
}

/** « Plutôt 45 km », « avec la Clio », « hier ». */
function tripChanged(said: Said, draft: Draft, context: Context): Change {
  const { carId, personId } = context.heard.details
  const km = kmSaid(said.text)
  const change = {
    ...(km !== null && { km, habitId: null }),
    ...(carId && { carId }),
    ...(personId && personId !== draft.personId && { personId, carId: null }),
    ...daySaid(said, draft, context),
  }
  const isOfIt = said.says(CORRECTS) || isShort(said)
  return isOfIt && Object.keys(change).length > 0 ? change : null
}

function valueChanged(said: Said, draft: Draft, context: Context): Change {
  const amountCents = anAmount(said)
  if (amountCents !== null) return { amountCents }
  const { accountId, amount } = context.heard.details
  const day = daySaid(said, draft, context)
  if (!said.says(CORRECTS) && !(day && isShort(said))) return null
  const change = {
    ...day,
    ...(accountId && { accountId }),
    ...(amount !== null && { amountCents: amount }),
  }
  return Object.keys(change).length > 0 ? change : null
}

const CHANGED: Partial<Record<Draft['kind'], Reader>> = {
  operation: operationChanged,
  share: shareChanged,
  repayment: repaymentChanged,
  cancellation: cancellationChanged,
  filing: filingChanged,
  trip: tripChanged,
  value: valueChanged,
  debt: operationChanged,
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
  // « Ajoute Hugo »: one more person, no new operation.
  const isOneMore = draft.isShared || draft.kind === 'share'
  const isPerson =
    isOneMore &&
    context.heard.details.personId !== null &&
    said.says(ADDS) &&
    isShort(said)
  if (said.says(QUESTION) && !isPerson) return null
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
