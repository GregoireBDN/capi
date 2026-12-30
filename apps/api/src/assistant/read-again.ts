import { monthOf, shiftMonth } from '#/common/calendar'
import type { AccountType } from '#/database/schema'
import { capital } from './answers/answer'
import { periodWords } from './answers/period-words'
import type {
  AssistantOtherAccountDto,
  AssistantOtherPeriodDto,
  AssistantReadDto,
} from './dto/read.dto'
import type { IntentId } from './intents'
import type { KnownNames, QuestionDetails } from './reading/details'
import { monthPeriod, yearPeriod, type QuestionPeriod } from './reading/period'
import type { SaidWords } from './reading/said-words'

interface Asked {
  readonly intent: IntentId
  readonly details: QuestionDetails
  readonly known: KnownNames
  readonly today: string
}

/** The accounts operations are on: the only ones they are asked of. */
const WITH_OPERATIONS: readonly AccountType[] = [
  'checking',
  'savings',
  'meal_voucher',
  'gift_card',
]
const PLACED: readonly AccountType[] = [
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
]

/** The types a request is asked of (every one when it is not here). */
const ASKED_OF: Partial<Record<IntentId, readonly AccountType[]>> = {
  spending: WITH_OPERATIONS,
  income: WITH_OPERATIONS,
  search: WITH_OPERATIONS,
  savings: WITH_OPERATIONS,
  investments: PLACED,
  crypto: ['crypto'],
}
/** All of them at once, as the question says it. */
const ALL: Partial<Record<IntentId, string>> = {
  investments: 'tous mes placements',
  crypto: 'toutes mes cryptos',
}

function otherAccounts({
  intent,
  details: { accountId, accountType },
  known,
}: Asked): AssistantOtherAccountDto[] {
  const types = ASKED_OF[intent]
  const one = known.accounts
    .filter(
      ({ id, type }) => id !== accountId && (types?.includes(type) ?? true),
    )
    .map(({ id, name }) => ({
      name,
      words: name,
      accountId: id,
      accountType: null,
    }))
  if (!accountId && !accountType) return one
  const words = ALL[intent] ?? 'tous mes comptes'
  const all = {
    name: capital(words),
    words,
    accountId: null,
    accountType: null,
  }
  return [...one, all]
}

/** As many as are seen without looking for them. */
const MONTHS = 6
const YEARS = 3

const isSame = (one: QuestionPeriod, other: QuestionPeriod | null) =>
  one.from === other?.from && one.to === other.to

function otherPeriods({
  intent,
  details: { period },
  today,
}: Asked): AssistantOtherPeriodDto[] {
  const year = Number(today.slice(0, 4))
  const years = Array.from({ length: YEARS }, (_, back) =>
    yearPeriod(year - back),
  )
  const months = Array.from({ length: MONTHS }, (_, back) =>
    monthPeriod(shiftMonth(monthOf(today), -back)),
  )
  const byRequest: Partial<Record<IntentId, readonly QuestionPeriod[]>> = {
    year: years,
    month: months,
    budget: months,
  }
  return (byRequest[intent] ?? [...months, years[0]])
    .filter((one) => !isSame(one, period))
    .map((one) => {
      const words = one === years[0] ? 'cette année' : periodWords(one, today)
      return { ...one, words, name: capital(words.replace(/^en /, '')) }
    })
}

/** The words of a question that were read, and what can take their place. */
export function readAgain(
  { account, period, unused, unknown }: SaidWords,
  asked: Asked,
): AssistantReadDto {
  return {
    account: account ? { said: account, others: otherAccounts(asked) } : null,
    period: period ? { said: period, others: otherPeriods(asked) } : null,
    unused,
    unknown,
  }
}

export const NOTHING_READ: AssistantReadDto = {
  account: null,
  period: null,
  unused: [],
  unknown: null,
}
