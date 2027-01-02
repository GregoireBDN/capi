import type { DividendsService } from '#/positions'
import { foldForMatch } from '#/common/fold-for-match'
import { POSITION_ACCOUNT_TYPES } from '#/database/schema/domain-enums'
import type { AssistantRowDto } from '../dto/reply.dto'
import {
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { dayWords, periodWords } from './period-words'

/** « Mon dernier dividende », « quand »: a day, not a sum. */
const LATEST = /\b(?:derniere?s?|quand)\b/
const NEXT = /\bprochain\w*\b/
/** « Quel ETF rapporte le plus ». */
const BEST = /\bquel\w*\b.*\bplus\b/

/**
 * The dividends of the PEA and the compte-titres (#1713, #1658), as their page has them:
 * information only, in no value and no income.
 */
export async function dividendsAnswer(
  dividends: DividendsService,
  { question, details, known, today, now }: Asked,
): Promise<Reply> {
  const { accountId, period } = details
  const accounts = known.accounts.filter(
    ({ id, type }) =>
      POSITION_ACCOUNT_TYPES.some((one) => one === type) &&
      (!accountId || id === accountId),
  )
  const [account] = accounts
  const link =
    accounts.length === 1
      ? linkToThing(account.name, `/accounts/${account.id}`)
      : linkTo('/accounts')
  if (!account)
    return reply(
      'text',
      'Les dividendes se notent sur un PEA ou un compte-titres.',
      {
        link,
      },
    )
  const lists = await Promise.all(
    accounts.map(({ id }) => dividends.list(id, now)),
  )
  const paid = lists
    .flatMap((one) => one.dividends)
    .filter(
      ({ paidOn }) => !period || (paidOn >= period.from && paidOn <= period.to),
    )
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
  const when = period ? periodWords(period, today) : 'en tout'
  const thing: Reply['thing'] =
    accounts.length === 1
      ? { kind: 'account', id: account.id }
      : { kind: 'page', id: '/accounts' }
  if (paid.length === 0)
    return reply(
      'text',
      `Pas de dividende${period ? ` ${when}` : ' encore'}.`,
      {
        thing,
        link,
      },
    )
  const rows = paid.map(
    ({ id, securityName, amountCents, paidOn }): AssistantRowDto => ({
      kind: 'dividend',
      id,
      name: securityName ?? 'Dividende',
      amountCents,
      date: paidOn,
    }),
  )
  const said = foldForMatch(question)
  const list = { thing, link }
  if (NEXT.test(said))
    return reply('text', 'Le prochain dividende n’est pas encore connu.', {
      ...list,
      rows: rows.slice(0, 1),
    })
  if (BEST.test(said)) return best(rows, when, list)
  if (!period && LATEST.test(said)) {
    const [last, ...before] = rows
    return reply('figure', last.name, {
      ...list,
      amountCents: last.amountCents,
      caption: `de dividende le ${dayWords(last.date!, today)}`,
      rows: before.slice(0, ROWS_SHOWN),
    })
  }
  return reply('figure', 'Dividendes', {
    ...list,
    amountCents: sum(rows),
    caption: `reçus ${when}`,
    rows: rows.slice(0, ROWS_SHOWN),
  })
}

const sum = (rows: readonly AssistantRowDto[]) =>
  rows.reduce((total, { amountCents }) => total + (amountCents ?? 0), 0)

/** What brought the most, then the others. */
function best(
  rows: readonly AssistantRowDto[],
  when: string,
  list: Partial<Reply>,
): Reply {
  const names = [...new Set(rows.map(({ name }) => name))]
  const [first, ...others] = names
    .map((name) => ({
      ...rows.find((row) => row.name === name)!,
      amountCents: sum(rows.filter((row) => row.name === name)),
      date: null,
    }))
    .sort((a, b) => b.amountCents - a.amountCents)
  return reply('figure', first.name, {
    ...list,
    amountCents: first.amountCents,
    caption: `de dividendes ${when}`,
    rows: others.slice(0, ROWS_SHOWN),
  })
}
