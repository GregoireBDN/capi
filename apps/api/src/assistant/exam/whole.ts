import type { IntentId } from '../intents'
import type { QuestionPeriod } from '../reading/period'
import { readQuestion, type Reading, type Subject } from '../reading/read'
import {
  afterCases,
  severalAfterCases,
  type Said,
  USE_CASES,
  type UseCase,
  type UseCaseAfter,
} from './cases'
import { EXAM_DAY, EXAM_NAMES } from './names'

type Field = keyof Said

const OPERATIONS: readonly Field[] = [
  'cat',
  'acc',
  'type',
  'shop',
  'also',
  'on',
  'against',
  'min',
  'max',
  'measure',
  'per',
  'by',
]
/** What each request narrows its answer with: none of it may be made up. */
const USED: Partial<Record<IntentId, readonly Field[]>> = {
  spending: OPERATIONS,
  income: OPERATIONS,
  search: [...OPERATIONS, 'amount'],
  balances: ['acc', 'type', 'on', 'measure'],
  net_worth: ['on', 'measure'],
  savings: ['acc', 'on', 'against', 'measure', 'per', 'by'],
  budget: ['cat', 'also', 'on', 'measure', 'per'],
  forecast: ['amount', 'measure'],
  subscriptions: ['shop', 'measure', 'per'],
  owed: ['who'],
  envelopes: ['env'],
  investments: ['acc', 'on', 'measure'],
  crypto: ['acc', 'measure'],
  month: ['on'],
  year: ['on'],
  payslips: ['on', 'measure'],
  documents: ['on', 'measure'],
  trips: ['who', 'on', 'measure'],
  cars: ['car', 'who', 'on', 'measure'],
  overview: [],
}

/** A period as the use cases write it. */
function written(period: QuestionPeriod | null): string | undefined {
  if (!period) return undefined
  const { from, to, unit } = period
  if (unit === 'all') return 'all'
  if (unit === 'month') return from.slice(0, 7)
  if (unit === 'year') return from.slice(0, 4)
  return from === to ? from : `${from}..${to}`
}

/** What is not said is not written in the use cases. */
const said = <T>(value: T | null): T | undefined => value ?? undefined

function saidBy({ details, said: words }: Reading): Said {
  return {
    cat: said(details.categoryId),
    acc: said(details.accountId),
    type: said(details.accountType),
    who: said(details.personId),
    env: said(details.envelopeId),
    car: said(details.carId),
    shop: said(details.sought),
    also:
      details.others
        .map(({ out, categoryId, sought }) =>
          [out ? '-' : '', categoryId ?? sought].join(''),
        )
        .join(' ') || undefined,
    on: written(details.period),
    against: written(details.against),
    amount: said(details.amount),
    min: said(details.minCents),
    max: said(details.maxCents),
    measure: said(details.measure),
    per: said(details.per),
    by: said(details.by),
    unused: words.unused.join(', ') || undefined,
  }
}

/** « SNCF » finds what « SNCF Connect » does. */
const same = (field: Field, got: unknown, wanted: unknown) =>
  field === 'shop' && typeof got === 'string' && typeof wanted === 'string'
    ? wanted.toLowerCase().startsWith(got.toLowerCase())
    : got === wanted

export interface Mistake {
  readonly ask: string
  readonly wanted: string
  readonly got: IntentId | null
  /** What was read wrong: « cat: rent instead of nothing ». */
  readonly wrong: readonly string[]
}

type Asked = readonly [
  ask: string,
  intent: IntentId | readonly IntentId[],
  said?: Said,
]

function mark([ask, intent, wantedSaid = {}]: Asked, reading: Reading) {
  const wanted = [intent].flat() as readonly IntentId[]
  const got = saidBy(reading)
  const right = reading.intent !== null && wanted.includes(reading.intent)
  const fields = new Set([
    ...(Object.keys(wantedSaid) as Field[]),
    'unused' as const,
    ...((reading.intent && USED[reading.intent]) ?? []),
  ])
  const wrong = [...fields]
    .filter((field) => !same(field, got[field], wantedSaid[field]))
    .map((field) => `${field}: ${got[field]} instead of ${wantedSaid[field]}`)
  return right && wrong.length === 0
    ? null
    : { ask, wanted: wanted.join(' or '), got: reading.intent, wrong }
}

export interface WholeScore {
  readonly asked: number
  readonly right: number
  readonly mistakes: readonly Mistake[]
}

/**
 * Asks every use case and marks the **whole** reading: the request, what it
 * is about, the days, the amounts and what is asked of the figure. One thing
 * read wrong is a wrong answer (2026-12-29: the request alone was right 74
 * times in 100, the whole 42).
 */
export function runWholeExam(
  cases: readonly UseCase[] = USE_CASES,
  after: readonly UseCaseAfter[] = [...afterCases, ...severalAfterCases],
): WholeScore {
  const read = (question: string, previous?: Subject) =>
    readQuestion(question, { known: EXAM_NAMES, today: EXAM_DAY, previous })
  const marks = [
    ...cases.map((one) => mark(one, read(one[0]))),
    ...after.map(([before, ...one]) => {
      const { intent, details } = read(before)
      const marked = mark(
        one,
        read(one[0], intent ? { ...details, intent } : undefined),
      )
      return marked && { ...marked, ask: `${before} › ${marked.ask}` }
    }),
  ]
  const mistakes = marks.filter((one) => one !== null)
  return {
    asked: marks.length,
    right: marks.length - mistakes.length,
    mistakes,
  }
}
