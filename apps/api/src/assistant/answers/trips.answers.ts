import { costPerKmText, kmText } from '@capi/shared/fuel'
import { Injectable } from '@nestjs/common'
import { monthOf } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { FuelService } from '#/fuel'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { monthWords, periodWords } from './period-words'

type Share = Awaited<ReturnType<FuelService['list']>>['shares'][number]
type Month = Awaited<ReturnType<FuelService['months']>>[number]

/** A share, and its months the question is about. */
interface Shared {
  readonly share: Share
  readonly months: readonly Month[]
}

/** « Ma part d’essence », « combien Léa me doit »: the money, not the km. */
const PART =
  /\b(?:doi[st]|devai\w+|doivent|parts?|partages?|moitie|chacun\w*|paie|repartition)\b/

const CARS = '/settings/cars'

/** The trips and the fuel shared with someone (#1713), as on their page. */
@Injectable()
export class TripsAnswers {
  constructor(private readonly fuel: FuelService) {}

  readonly answers: Answers = { trips: (asked) => this.asked(asked) }

  private async asked(asked: Asked): Promise<Reply> {
    const { personId, measure } = asked.details
    const { shares } = await this.fuel.list(asked.now)
    const person = asked.known.people.find(({ id }) => id === personId)
    const chosen = shares.filter(
      ({ contactId }) => !personId || contactId === personId,
    )
    if (chosen.length === 0)
      return reply(
        'text',
        person
          ? `Pas de trajet partagé avec ${person.name}.`
          : 'Pas encore de trajet partagé.',
        { link: linkTo(CARS) },
      )
    if (measure === 'cost') return costs(chosen)
    const all = await Promise.all(
      chosen.map(async (share) => ({
        share,
        months: await this.fuel.months(share.id, asked.now),
      })),
    )
    const period = asked.details.period ?? latest(all)
    const shared = all.map(({ share, months }) => ({
      share,
      months: months.filter(({ month }) => isIn(month, period)),
    }))
    if (shared.every(({ months }) => months.length === 0))
      return reply('text', `Pas de trajet ${whenWords(period, asked)}.`, {
        link: linkTo(CARS),
      })
    return told(asked, shared, period)
  }
}

/** The month under way, else the last one with something in it. */
function latest(all: readonly Shared[]): QuestionPeriod | null {
  const month = all
    .flatMap(({ months }) => months.map((one) => one.month))
    .sort()
    .at(-1)
  return month
    ? { from: `${month}-01`, to: `${month}-01`, unit: 'month' }
    : null
}

/** A month is shared out whole: « cette semaine » is its month. */
const isIn = (month: string, period: QuestionPeriod | null) =>
  !period || (month >= monthOf(period.from) && month <= monthOf(period.to))

/** « En novembre »; « en décembre, pour l’instant » while it is not over. */
function whenWords(period: QuestionPeriod | null, { today }: Asked): string {
  if (!period) return 'depuis le début'
  const month = monthOf(period.from)
  if (month !== monthOf(period.to)) return periodWords(period, today)
  const now = month === monthOf(today) ? ', pour l’instant' : ''
  return `en ${monthWords(month, today)}${now}`
}

const total = <T>(all: readonly T[], of: (one: T) => number) =>
  all.reduce((sum, one) => sum + of(one), 0)

/** Each one's km: said on « Au km », else those of the trips noted. */
function kmBy(who: 'me' | 'contact', months: readonly Month[]): number {
  return total(months, ({ perKm, trips }) => {
    if (perKm) return who === 'me' ? perKm.ownerKm : perKm.contactKm
    return total(
      trips.filter(({ borrower }) => borrower === who),
      ({ km }) => km,
    )
  })
}

const partOf = (months: readonly Month[]) =>
  total(months, ({ contactCents }) => contactCents)

const named = (name: string, km: number) =>
  km > 0 ? `${name}, ${kmText(km)}` : name

function told(
  asked: Asked,
  shared: readonly Shared[],
  period: QuestionPeriod | null,
): Reply {
  const { personId } = asked.details
  const all = shared.flatMap(({ months }) => months)
  const [{ share }] = shared
  const alone = shared.length === 1
  const theirs = kmBy('contact', all)
  const when = whenWords(period, asked)
  const rest: Partial<Reply> = {
    thing: alone
      ? { kind: 'person', id: share.contactId }
      : { kind: 'page', id: CARS },
    rows: rowsOf(shared, all),
    link: alone
      ? {
          ...linkToThing(share.contactName, `/owed/${share.contactId}`)!,
          period: all.length === 1 ? all[0].month : null,
        }
      : linkTo('/owed'),
  }
  if (PART.test(foldForMatch(asked.question))) {
    const cents = partOf(all)
    return reply('figure', alone ? share.contactName : 'Essence', {
      ...rest,
      amountCents: Math.abs(cents),
      caption: `${cents < 0 ? 'que vous lui devez pour l’essence' : 'pour sa part d’essence'} ${when}`,
    })
  }
  const km = personId ? theirs : theirs + kmBy('me', all)
  if (km === 0) return reply('text', `Pas de trajet noté ${when}.`, rest)
  return reply(
    'figure',
    alone
      ? personId
        ? share.contactName
        : `Avec ${share.contactName}`
      : 'Trajets',
    { ...rest, words: kmText(km), caption: when },
  )
}

/** Who did how many km and their part of the fuel, or the trips noted. */
function rowsOf(
  shared: readonly Shared[],
  all: readonly Month[],
): AssistantRowDto[] {
  const people = shared.map(({ share, months }) => ({
    kind: 'person' as const,
    id: share.contactId,
    name: named(share.contactName, kmBy('contact', months)),
    amountCents: partOf(months),
    date: null,
  }))
  const mine = total(all, ({ potCents }) => potCents) - partOf(all)
  return [
    ...people,
    {
      kind: 'trip' as const,
      id: 'me',
      name: named('Vous', kmBy('me', all)),
      amountCents: mine,
      date: null,
    },
  ].slice(0, ROWS_SHOWN)
}

/** « Combien coûte un kilomètre »: in each car, the user's own first. */
function costs(shares: readonly Share[]): Reply {
  const [first, ...others] = shares
    .flatMap(({ cars }) => cars)
    .sort((a, b) => Number(b.driver === 'me') - Number(a.driver === 'me'))
    .flatMap(({ id, name, costNow }) => {
      const cost = costPerKmText(costNow)
      return cost ? [{ id, name, cost }] : []
    })
  if (!first)
    return reply('text', 'Pas encore assez de pleins pour le savoir.', {
      link: linkTo(CARS),
    })
  return reply('figure', first.name, {
    thing: { kind: 'page', id: CARS },
    words: first.cost,
    caption: 'd’essence',
    rows: others.map(({ id, name, cost }) => ({
      kind: 'trip',
      id,
      name: `${name}, ${cost}`,
      amountCents: null,
      date: null,
    })),
    link: linkTo(CARS),
  })
}
