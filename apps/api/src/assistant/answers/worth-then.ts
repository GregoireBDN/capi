import type { AccountsService, AccountWithBalance } from '#/accounts'
import { addDays } from '#/common/calendar'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import { type Asked, reply, type Reply, ROWS_SHOWN } from './answer'
import { dayWords, thanWords } from './period-words'

/** Accounts a figure is about, and how the answer names them. */
export interface Chosen {
  readonly name: string
  readonly has: (accountId: string) => boolean
  readonly rest: Partial<Reply>
}

const sumOf = (accounts: readonly AccountWithBalance[]) =>
  accounts.reduce((sum, { balanceCents }) => sum + (balanceCents ?? 0), 0)

/** « Combien j’avais fin juin »: the days said are over. */
export const isPast = (
  period: QuestionPeriod | null,
  today: string,
): period is QuestionPeriod => period !== null && period.to < today

/** What the accounts were worth at the end of days that are over. */
export async function worthThen(
  accounts: AccountsService,
  { today }: Asked,
  { period, chosen }: { period: QuestionPeriod; chosen: Chosen },
): Promise<Reply> {
  const { name, has, rest } = chosen
  const then = (await accounts.list({ asOf: period.to })).filter(
    ({ id, balanceCents }) => has(id) && balanceCents !== null,
  )
  const when = `le ${dayWords(period.to, today)}`
  if (then.length === 0)
    return reply('text', `Pas de solde connu ${when}.`, rest)
  return reply('figure', name, {
    ...rest,
    amountCents: sumOf(then),
    caption: when,
    rows: then.length > 1 ? then.slice(0, ROWS_SHOWN).map(accountRow) : [],
  })
}

/** « A augmenté de combien »: the worth now, less what it was. */
export async function worthChange(
  accounts: AccountsService,
  { today, details }: Asked,
  { name, has, rest }: Chosen,
): Promise<Reply> {
  const { period, against } = details
  const end = period && period.to < today ? period.to : today
  const from =
    against?.to ?? addDays(period?.from ?? `${today.slice(0, 7)}-01`, -1)
  const [now, then] = await Promise.all(
    [end, from].map(async (asOf) =>
      (await accounts.list({ asOf })).filter(({ id }) => has(id)),
    ),
  )
  if (then.every(({ balanceCents }) => balanceCents === null))
    return reply(
      'text',
      `Pas de solde connu le ${dayWords(from, today)}.`,
      rest,
    )
  const than = thanWords({ from, to: from, unit: 'day' }, today)
  const change = sumOf(now) - sumOf(then)
  if (change === 0) return reply('text', `Autant ${than}.`, rest)
  const before = new Map(then.map((one) => [one.id, one.balanceCents ?? 0]))
  const rows = now
    .map((one) => ({
      ...one,
      balanceCents: (one.balanceCents ?? 0) - (before.get(one.id) ?? 0),
    }))
    .filter(({ balanceCents }) => balanceCents !== 0)
    .sort((a, b) => Math.abs(b.balanceCents) - Math.abs(a.balanceCents))
  return reply('figure', name, {
    ...rest,
    amountCents: Math.abs(change),
    caption: `de ${change > 0 ? 'plus' : 'moins'} ${than}`,
    rows: rows.length > 1 ? rows.slice(0, ROWS_SHOWN).map(accountRow) : [],
  })
}

export const accountRow = ({
  id,
  name,
  balanceCents,
}: {
  readonly id: string
  readonly name: string
  readonly balanceCents: number | null
}): AssistantRowDto => ({
  kind: 'account',
  id,
  name,
  amountCents: balanceCents,
  date: null,
})
