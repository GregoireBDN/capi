import { Injectable } from '@nestjs/common'
import { valueInCents } from '#/common/decimal'
import { foldForMatch } from '#/common/fold-for-match'
import { CryptoService, KNOWN_COINS } from '#/crypto'
import type { AccountType } from '#/database/schema/domain-enums'
import { DashboardService } from '#/dashboard'
import { InvestmentsService } from '#/investments'
import type { AssistantRowDto } from '../dto/reply.dto'
import { type Named, readName } from '../reading/names'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { curveOf, nextMonths, onCurve } from './over-months'
import { dayWords } from './period-words'

/** What is asked of a holding: its worth unless the words say another. */
type Measure = 'value' | 'gain' | 'invested'

/** The figures every holding has: an account, a coin, all of them. */
interface Holding {
  readonly valueCents: number | null
  readonly gainCents: number | null
  readonly investedCents: number | null
}

const GAIN =
  /\b(?:gagn|gain|perd|perte|plus value|moins value|rapport|perf|rendement|mont[ei]|baiss)/
const INVESTED = /\b(?:investi|verse|verses|mis|mise|place)\b/
const PRICE = /\b(?:cours|prix)\b/

/** The kinds of investment by the words that say them. */
const TYPES: readonly [RegExp, AccountType, string][] = [
  [/\bpea\b|\bplan epargne en actions\b/, 'brokerage', 'PEA'],
  [/\bassurances? vie\b/, 'life_insurance', 'Assurance vie'],
  [/\bcomptes? titres?\b/, 'securities', 'Compte-titres'],
  [
    /\bepargne salariale\b|\bpee\b|\bpercol?\b|\bparticipation\b|\binteressement\b/,
    'employee_savings',
    'Épargne salariale',
  ],
]

/** What the investments are worth, coins included. */
@Injectable()
export class HoldingsAnswers {
  constructor(
    private readonly investmentsOf: InvestmentsService,
    private readonly cryptoOf: CryptoService,
    private readonly dashboard: DashboardService,
  ) {}

  readonly answers: Answers = {
    investments: (asked) => this.investments(asked),
    crypto: (asked) => this.crypto(asked),
  }

  private async investments(asked: Asked): Promise<Reply> {
    const { question, details, today, now } = asked
    const said = foldForMatch(question)
    const link = linkTo('/accounts')
    if (/\bdividendes?\b/.test(said))
      return reply('text', 'Les dividendes sont sur la page du compte.', {
        thing: { kind: 'page', id: '/accounts' },
        link,
      })
    const accounts = (await this.investmentsOf.summary(now)).accounts.map(
      (account) => ({ ...account, investedCents: account.contributionsCents }),
    )
    const named = accounts.filter(({ id }) => id === details.accountId)
    const type = TYPES.find(([words]) => words.test(said))
    const chosen =
      named.length > 0
        ? named
        : accounts.filter((account) => !type || account.type === type[1])
    if (chosen.length === 0)
      return reply(
        'text',
        `Pas encore ${type ? `de « ${type[2]} »` : 'de placement'}.`,
        {
          link,
        },
      )
    const measure = measureOf(said)
    const ids = new Set(chosen.map(({ id }) => id))
    if (chosen.length === 1) {
      const [{ id, name, valueDate }] = chosen
      return this.overMonths(asked, ids, {
        measure,
        now: measured(measure, chosen, {
          title: name,
          thing: { kind: 'account', id },
          value: valueDate ? `au ${dayWords(valueDate, today)}` : null,
          link: linkToThing(name, `/accounts/${id}`),
        }),
      })
    }
    return this.overMonths(asked, ids, {
      measure,
      now: measured(measure, chosen, {
        title: type ? type[2] : 'Placements',
        thing: { kind: 'page', id: '/accounts' },
        value: 'en tout',
        rows: chosen.map((account) => row(account, account[KEYS[measure]])),
        link,
      }),
    })
  }

  /** What they were worth, month after month; a gain is not drawn. */
  private async overMonths(
    asked: Asked,
    accounts: ReadonlySet<string>,
    { now, measure }: { now: Reply; measure: Measure },
  ): Promise<Reply> {
    if (measure !== 'value' || now.amountCents === null) return now
    return onCurve(
      {
        ...now,
        rows: asked.drawn ? [] : now.rows,
        followUps: nextMonths(asked),
      },
      await curveOf(this.dashboard, asked, (id) => accounts.has(id)),
      asked.today,
    )
  }

  private async crypto(asked: Asked): Promise<Reply> {
    const { question, now } = asked
    const said = foldForMatch(question)
    const { assets, accounts, totals } = await this.cryptoOf.portfolio(now)
    const page = {
      thing: { kind: 'page', id: '/crypto' },
      link: linkTo('/crypto'),
    } as const
    const measure = measureOf(said)
    const coin = coinIn(
      question,
      assets.map((asset) => ({ ...asset, id: asset.assetId })),
    )
    if (coin && PRICE.test(said) && coin.priceEur !== null)
      return reply('figure', coin.name, {
        ...page,
        amountCents: Number(valueInCents('1', coin.priceEur)),
        caption: `pour 1 ${coin.symbol}`,
      })
    if (coin)
      return measured(measure, [coin], {
        ...page,
        title: coin.name,
        value: 'aujourd’hui',
        rows:
          measure === 'value' && coin.places.length > 1
            ? coin.places.map((place) =>
                row(
                  { id: place.accountId, name: place.name },
                  place.valueCents,
                ),
              )
            : [],
      })
    const other = coinIn(
      question,
      KNOWN_COINS.map(({ assetId, name }) => ({ id: assetId, name })),
    )
    if (other)
      return reply('text', `Pas de ${other.name} dans vos cryptos.`, page)
    if (accounts.length === 0)
      return reply('text', 'Pas encore de crypto.', page)
    return this.overMonths(
      asked,
      new Set(accounts.map(({ accountId }) => accountId)),
      {
        measure,
        now: measured(measure, [totals], {
          ...page,
          title: 'Crypto',
          value: 'aujourd’hui',
          rows:
            measure === 'value' && accounts.length > 1
              ? accounts.map(({ accountId, name, valueCents }) =>
                  row({ id: accountId, name }, valueCents),
                )
              : [],
        }),
      },
    )
  }
}

const KEYS = {
  value: 'valueCents',
  gain: 'gainCents',
  invested: 'investedCents',
} as const satisfies Record<Measure, keyof Holding>

function measureOf(said: string): Measure {
  if (GAIN.test(said)) return 'gain'
  return INVESTED.test(said) ? 'invested' : 'value'
}

/** « Bitcoin » is Bitcoin, though « Bitcoin Cash » says it too. */
function coinIn<T extends Named>(question: string, coins: readonly T[]) {
  return (
    readName(question, coins) ??
    readName(
      question,
      coins.filter(({ name }) => !name.includes(' ')),
    )
  )
}

/** The one figure asked of holdings, summed over the ones that have it. */
function measured(
  measure: Measure,
  holdings: readonly Holding[],
  {
    title,
    value,
    rows = [],
    ...rest
  }: Pick<Reply, 'title' | 'thing' | 'link'> & {
    readonly value: string | null
    readonly rows?: AssistantRowDto[]
  },
): Reply {
  const known = holdings.flatMap((one) => one[KEYS[measure]] ?? [])
  if (known.length === 0)
    return reply(
      'text',
      measure === 'value'
        ? 'Pas encore de valeur.'
        : 'Je ne sais pas combien vous y avez mis.',
      rest,
    )
  const amountCents = known.reduce((sum, cents) => sum + cents, 0)
  const caption = {
    value,
    gain: `${amountCents < 0 ? 'perdus' : 'gagnés'} depuis le début`,
    invested: 'investis',
  }[measure]
  return reply('figure', title, {
    ...rest,
    amountCents: measure === 'gain' ? Math.abs(amountCents) : amountCents,
    caption,
    rows: rows.slice(0, ROWS_SHOWN),
  })
}

function row(
  { id, name }: { id: string; name: string },
  amountCents: number | null,
): AssistantRowDto {
  return { kind: 'account', id, name, amountCents, date: null }
}
