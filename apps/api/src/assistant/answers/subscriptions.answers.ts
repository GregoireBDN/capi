import { Injectable } from '@nestjs/common'
import { foldForMatch } from '#/common/fold-for-match'
import { type RecurringItemDto, RecurringService } from '#/recurring'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { Measure } from '../reading/measure'
import { readName } from '../reading/names'
import { type Asked, linkTo, reply, type Reply, ROWS_SHOWN } from './answer'
import { countWords, timesWords } from './number-words'
import { dayWords } from './period-words'

const LINK = linkTo('/subscriptions')
const PAGE = { kind: 'page', id: '/subscriptions' } as const

/** Some of what comes back every month, and how the answer names them. */
interface Listed {
  readonly asked: Asked
  readonly items: readonly RecurringItemDto[]
  readonly title: string
}

/** What comes back: one item, or all of them, and what is asked of it. */
@Injectable()
export class SubscriptionsAnswers {
  constructor(private readonly recurring: RecurringService) {}

  /** What is paid next, whatever the month: used past its end too. */
  async coming(asked: Asked): Promise<Reply> {
    const items = await this.current(asked.today)
    return next({ asked, items, title: 'À venir' })
  }

  async answer(asked: Asked): Promise<Reply> {
    const { details } = asked
    const items = await this.current(asked.today)
    const { one, several } = said(asked, items)
    if (one) return (OF_ONE[details.measure ?? 'share'] ?? price)(one, asked)
    if (details.sought && !several)
      return reply('text', `Pas d’abonnement « ${details.sought} ».`, {
        thing: PAGE,
        link: LINK,
        followUps: [`Combien j’ai dépensé chez ${details.sought} ?`],
      })
    // « mes charges fixes », « mon prochain prélèvement »: all of them.
    const all = /\b(?:charges?|fixes?|factures?|prelevements?)\b/.test(
      foldForMatch(asked.question),
    )
    const shown = several ?? items.filter((item) => all || item.isSubscription)
    const listed: Listed = {
      asked,
      items: shown,
      title: all && !several ? 'Ce qui revient' : 'Abonnements',
    }
    if (shown.length === 0)
      return reply('text', 'Pas encore d’abonnement.', { link: LINK })
    return (OF_ALL[details.measure ?? 'share'] ?? total)(listed)
  }

  private async current(today: string): Promise<RecurringItemDto[]> {
    const items = await this.recurring.list('confirmed', today)
    return items.filter(
      ({ direction, active, ended }) =>
        direction === 'debit' && active && !ended,
    )
  }
}

/** « Netflix » by its name, « mon forfait mobile » by its category. */
function said(
  { question, details }: Asked,
  items: readonly RecurringItemDto[],
): { one?: RecurringItemDto; several?: RecurringItemDto[] } {
  const named =
    items.find(({ name }) => name === details.sought) ??
    readName(question, items)
  if (named) return { one: named }
  const filed = items.filter(
    ({ categoryId }) =>
      categoryId !== null && categoryId === details.categoryId,
  )
  if (filed.length === 0) return {}
  return filed.length === 1 ? { one: filed[0] } : { several: filed }
}

const yearly = ({ details }: Asked) => details.per === 'year'
const costOf = (item: RecurringItemDto, asked: Asked) =>
  yearly(asked) ? item.ownYearlyCostCents : item.ownMonthlyEquivalentCents
const each = (asked: Asked) => (yearly(asked) ? 'par an' : 'par mois')

const thingOf = ({ id }: RecurringItemDto) =>
  ({ kind: 'subscription', id }) as const
const row = (
  { id, name }: RecurringItemDto,
  amountCents: number,
  date: string | null = null,
): AssistantRowDto => ({ kind: 'subscription', id, name, amountCents, date })

/** « Combien coûte Netflix ». */
function price(item: RecurringItemDto, asked: Asked): Reply {
  const { today } = asked
  return reply('figure', item.name, {
    thing: thingOf(item),
    amountCents: costOf(item, asked),
    caption: each(asked),
    note: item.nextExpectedDate
      ? `Prochain le ${dayWords(item.nextExpectedDate, today)}`
      : null,
    link: LINK,
    followUps: yearly(asked) ? [] : ['Et par an ?'],
  })
}

function nextOf(item: RecurringItemDto, { today }: Asked): Reply {
  const rest = { thing: thingOf(item), link: LINK }
  return item.nextExpectedDate
    ? reply('figure', item.name, {
        ...rest,
        words: `Le ${dayWords(item.nextExpectedDate, today)}`,
        amountCents: item.typicalAmountCents,
        caption: 'à payer',
      })
    : reply('text', 'Pas de date prévue.', rest)
}

/** « Netflix a augmenté ? ». */
function priceChange(item: RecurringItemDto, { today }: Asked): Reply {
  const { priceChangeCents: change, priceChangedOn } = item
  const rest = { thing: thingOf(item), link: LINK }
  if (!change) return reply('text', 'Le prix n’a pas changé.', rest)
  const since = priceChangedOn
    ? ` depuis le ${dayWords(priceChangedOn, today)}`
    : ''
  return reply('figure', item.name, {
    ...rest,
    amountCents: Math.abs(change),
    caption: `de ${change > 0 ? 'plus' : 'moins'}${since}`,
  })
}

const OF_ONE: Partial<
  Record<Measure, (item: RecurringItemDto, asked: Asked) => Reply>
> = {
  when: nextOf,
  coming: nextOf,
  compare: priceChange,
  first: (item, { today }) =>
    reply('figure', item.name, {
      thing: thingOf(item),
      words: `Depuis le ${dayWords(item.firstSeenDate, today)}`,
      caption: `${timesWords(item.occurrenceCount)} en tout`,
      link: LINK,
    }),
}

const byCost = (asked: Asked) => (a: RecurringItemDto, b: RecurringItemDto) =>
  costOf(b, asked) - costOf(a, asked)

function total({ asked, items, title }: Listed): Reply {
  return reply('figure', title, {
    thing: PAGE,
    amountCents: items.reduce((sum, item) => sum + costOf(item, asked), 0),
    caption: each(asked),
    rows: [...items]
      .sort(byCost(asked))
      .slice(0, ROWS_SHOWN)
      .map((item) => row(item, costOf(item, asked))),
    link: LINK,
    followUps: yearly(asked) ? [] : ['Et par an ?'],
  })
}

function dearest({ asked, items }: Listed): Reply {
  const [first, ...others] = [...items].sort(byCost(asked))
  return reply('figure', first.name, {
    thing: thingOf(first),
    amountCents: costOf(first, asked),
    caption: each(asked),
    rows: others
      .slice(0, ROWS_SHOWN)
      .map((item) => row(item, costOf(item, asked))),
    link: LINK,
  })
}

/** « Quels abonnements ont augmenté ». */
function raised({ asked, items }: Listed): Reply {
  const changed = items
    .filter(({ priceChangeCents }) => (priceChangeCents ?? 0) > 0)
    .sort((a, b) => b.priceChangeCents! - a.priceChangeCents!)
  if (changed.length === 0)
    return reply('text', 'Aucun n’a augmenté.', { thing: PAGE, link: LINK })
  const [first] = changed
  if (changed.length === 1) return priceChange(first, asked)
  return reply('figure', 'En hausse', {
    thing: PAGE,
    words: countWords(changed.length, 'abonnement'),
    rows: changed
      .slice(0, ROWS_SHOWN)
      .map((item) => row(item, item.priceChangeCents!, item.priceChangedOn)),
    link: LINK,
  })
}

/** « Mon prochain prélèvement »: the days they are expected on. */
function next({ asked, items }: Listed): Reply {
  const { today } = asked
  const dated = items
    .flatMap((item) => {
      const date = item.nextExpectedDate
      return date && date >= today ? [{ item, date }] : []
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const [first, ...others] = dated
  if (!first)
    return reply('text', 'Rien de prévu.', { thing: PAGE, link: LINK })
  return reply('figure', first.item.name, {
    thing: thingOf(first.item),
    words: `Le ${dayWords(first.date, today)}`,
    amountCents: first.item.typicalAmountCents,
    caption: 'à payer',
    rows: others
      .slice(0, ROWS_SHOWN)
      .map(({ item, date }) => row(item, item.typicalAmountCents, date)),
    link: LINK,
  })
}

/** « Mon plus vieil abonnement », « depuis quand ». */
function oldest({ asked, items }: Listed): Reply {
  const [first, ...others] = [...items].sort((a, b) =>
    a.firstSeenDate.localeCompare(b.firstSeenDate),
  )
  return reply('figure', first.name, {
    thing: thingOf(first),
    words: `Depuis le ${dayWords(first.firstSeenDate, asked.today)}`,
    rows: others
      .slice(0, ROWS_SHOWN)
      .map((item) => row(item, costOf(item, asked), item.firstSeenDate)),
    link: LINK,
  })
}

const OF_ALL: Partial<Record<Measure, (listed: Listed) => Reply>> = {
  count: (listed) => ({
    ...total(listed),
    words: countWords(listed.items.length, 'abonnement'),
  }),
  largest: dearest,
  compare: raised,
  coming: next,
  when: next,
  first: oldest,
}
