import { costPerKmText, kmText } from '@capi/shared/fuel'
import { Injectable } from '@nestjs/common'
import { monthEnd, monthOf, monthsBetween, monthStart } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { FuelService, type LastReading, lastReadings } from '#/fuel'
import { TransactionsService } from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { fact, isDrawable } from './at-a-glance'
import {
  ALL_CARS,
  type Car,
  carRow,
  CARS,
  carsOf,
  costs,
  odometers,
  type Share,
} from './car-costs'
import { countedIn, type Found, foundWords, lastKnown } from './last-known'
import { barsOf, MORE_MONTHS, monthsUpTo } from './over-months'
import { dayWords, monthBefore, monthWords, periodWords } from './period-words'
import { Scope } from './scope'
import { unknownAfter } from './unknown-after'

type Month = Awaited<ReturnType<FuelService['months']>>[number]
type Fill = Month['fills'][number]

/** What is known of the cars a question is about. */
interface Known {
  readonly shares: readonly Share[]
  readonly cars: readonly Car[]
  /** Every month of their pots, the newest first. */
  readonly months: readonly (Month & { readonly shareId: string })[]
  readonly readings: readonly LastReading[]
}

/**
 * « Des infos sur mes voitures » (#1809): the fuel of the month, as
 * Opérations counts it, then what Voitures knows of each car.
 */
@Injectable()
export class CarsAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly fuel: FuelService,
    private readonly transactions: TransactionsService,
  ) {}

  readonly answers: Answers = { cars: (asked) => this.asked(asked) }

  private async asked(asked: Asked): Promise<Reply> {
    const known = await this.known(asked)
    const { cars, readings } = known
    const { measure } = asked.details
    if (cars.length === 0)
      return reply('text', 'Pas encore de voiture.', { link: linkTo(CARS) })
    if (measure === 'odometer') return odometers(cars, readings, asked.today)
    if (measure === 'cost') return costs(cars)
    const [only, ...others] = cars
    if (others.length === 0) return this.one(asked, known, only)
    if (measure === 'largest') return this.dearest(asked, known)
    return this.all(asked, known)
  }

  private async known({ details, now }: Asked): Promise<Known> {
    const [{ shares }, readings] = await Promise.all([
      this.fuel.list(now),
      lastReadings(this.database.db),
    ])
    const { carId, personId } = details
    const theirs = shares.filter(
      ({ contactId }) => !personId || contactId === personId,
    )
    const cars = carsOf(theirs)
      .filter(({ id }) => !carId || id === carId)
      // « La voiture de Camille »: the one Camille drives.
      .filter(({ driver }) => carId || !personId || driver === 'contact')
    const months = await Promise.all(
      theirs.map(async ({ id }) =>
        (await this.fuel.months(id, now)).map((month) => ({
          ...month,
          shareId: id,
        })),
      ),
    )
    return { shares: theirs, cars, months: months.flat(), readings }
  }

  /** The fuel of them all, each car's under it, then each one's part. */
  private async all(asked: Asked, known: Known): Promise<Reply> {
    const found = await this.found(asked, known)
    if (!found) return noFill(asked, null)
    const { period } = found
    const amountOf = (days: Days) => this.fuelOn(days, asked, known)
    const [amountCents, chart] = await Promise.all([
      amountOf(period),
      this.drawn(asked, monthsShown(asked, period), amountOf),
    ])
    return reply('figure', 'Voitures', {
      thing: ALL_CARS,
      amountCents,
      caption: `de carburant ${foundWords(found, asked.today)}`,
      chart,
      rows: rowsOf(known, period, asked.today),
      ...(await this.until(asked, period)),
      link: linkTo(CARS),
      followUps: next(period, asked.today),
    })
  }

  /**
   * What the tanks took, whoever owes a part of it: the fills of the months
   * shared out, before them what Opérations counts.
   */
  private async fuelOn(
    { from, to }: Days,
    asked: Asked,
    { shares, months }: Known,
  ): Promise<number> {
    const scope = this.fuelOf(asked, shares)
    const each = await Promise.all(
      monthsBetween(monthOf(from), monthOf(to)).map(async (month) => {
        const days = {
          from: from > monthStart(month) ? from : monthStart(month),
          to: to < monthEnd(month) ? to : monthEnd(month),
        }
        const shared = months.filter((one) => one.month === month)
        return shared.length > 0
          ? sumOf(
              within(
                shared.flatMap(({ fills }) => fills),
                days,
              ),
            )
          : (await scope.total(days)).cents
      }),
    )
    return each.reduce((sum, cents) => sum + cents, 0)
  }

  private found(asked: Asked, { shares }: Known): Promise<Found | null> {
    const counted = countedIn(this.fuelOf(asked, shares))
    return lastKnown(this.database.db, asked, counted)
  }

  /**
   * One car: its fuel, then all that is known of it. Nobody knows which one
   * took what before they were shared out: the days start there.
   */
  private async one(asked: Asked, known: Known, car: Car): Promise<Reply> {
    const fills = fillsOf(car, known)
    const amountOf = (days: Days) => Promise.resolve(sumOf(within(fills, days)))
    const found = await lastKnown(this.database.db, asked, {
      has: (days) => Promise.resolve(within(fills, days).length > 0),
      lastWithin: (days) =>
        Promise.resolve(within(fills, days).map(monthOfFill).at(0) ?? null),
    })
    if (!found || within(fills, found.period).length === 0)
      return noFill(asked, car)
    const starts = startOf(known)
    const period = since(found.period, starts)
    const months = monthsShown(asked, period)
    return reply('figure', car.name, {
      thing: { kind: 'car', id: car.id },
      amountCents: await amountOf(period),
      caption: `de carburant ${foundWords({ ...found, period }, asked.today)}`,
      chart: await this.drawn(asked, months && since(months, starts), amountOf),
      rows: facts(car, known.readings, { last: fills[0], today: asked.today }),
      ...(await this.until(asked, period)),
      link: linkTo(CARS),
      followUps: next(period, asked.today),
    })
  }

  /** « Quelle voiture coûte le plus »: that one, then the others. */
  private async dearest(asked: Asked, known: Known): Promise<Reply> {
    const found = await this.found(asked, known)
    if (!found) return noFill(asked, null)
    const [first, ...others] = known.cars
      .map((car) => ({
        car,
        cents: sumOf(within(fillsOf(car, known), found.period)),
      }))
      .sort((a, b) => b.cents - a.cents)
    return reply('figure', first.car.name, {
      thing: { kind: 'car', id: first.car.id },
      amountCents: first.cents,
      caption: `de carburant ${foundWords(found, asked.today)}`,
      rows: others
        .slice(0, ROWS_SHOWN)
        .map(({ car, cents }) => carRow(car, { amountCents: cents })),
      link: linkTo(CARS),
    })
  }

  /** A tank may be on the next statement. */
  private until(asked: Asked, period: QuestionPeriod) {
    return unknownAfter(this.database.db, period, { ...asked, found: true })
  }

  /** What their fuel is filed under: Opérations counts the same. */
  private fuelOf(asked: Asked, shares: readonly Share[]): Scope {
    const [first = null, ...others] = new Set(
      shares.flatMap(({ categoryIds }) => categoryIds),
    )
    return new Scope(
      this.transactions,
      {
        ...asked,
        details: {
          ...asked.details,
          categoryId: first,
          sought: null,
          others: others.map((categoryId) => ({
            categoryId,
            sought: null,
            out: false,
          })),
        },
      },
      'expense',
    )
  }

  private async drawn(
    asked: Asked,
    months: QuestionPeriod | null,
    amountOf: (days: Days) => Promise<number>,
  ): Promise<Reply['chart']> {
    const chart = await barsOf(
      this.database.db,
      {
        ...asked,
        drawn: true,
        details: { ...asked.details, period: months },
      },
      amountOf,
    )
    return isDrawable(chart) ? chart : null
  }
}

interface Days {
  readonly from: string
  readonly to: string
}

/** The months asked, else the ones up to the one answered. */
function monthsShown({ details, drawn, today }: Asked, period: QuestionPeriod) {
  if (drawn) return details.period
  return period.unit === 'month'
    ? monthsUpTo(monthOf(period.from), today)
    : null
}

/** The first day the cars are shared out, whoever with. */
const startOf = ({ shares }: Known) =>
  shares.map(({ startsOn }) => startsOn).sort()[0]

const since = (period: QuestionPeriod, day: string): QuestionPeriod =>
  period.from >= day ? period : { ...period, from: day, unit: 'span' }

/** Asked next, after a month alone. */
const next = (period: QuestionPeriod, today: string): string[] =>
  period.unit === 'month' ? [monthBefore(period, today), MORE_MONTHS] : []

const monthOfFill = ({ bookingDate }: Fill) => monthOf(bookingDate)
const sumOf = (fills: readonly Fill[]) =>
  fills.reduce((sum, { amountCents }) => sum + amountCents, 0)
const within = (fills: readonly Fill[], { from, to }: Days) =>
  fills.filter(({ bookingDate: day }) => day >= from && day <= to)

/** The newest first. */
const fillsOf = (car: Pick<Car, 'id'>, { months }: Known): Fill[] =>
  months
    .flatMap(({ fills }) => fills)
    .filter(({ carId }) => carId === car.id)
    .sort((a, b) => b.bookingDate.localeCompare(a.bookingDate))

/**
 * Each car, then each one's part. Who took what is only known since they
 * are shared out: nothing before, and since when for days that go further.
 */
function rowsOf(
  known: Known,
  period: QuestionPeriod,
  today: string,
): AssistantRowDto[] {
  const starts = monthOf(startOf(known))
  if (monthOf(period.to) < starts) return []
  const from =
    starts > monthOf(period.from) ? `depuis ${monthWords(starts, today)}` : null
  return [
    ...known.cars.map((car) =>
      carRow(car, {
        amountCents: sumOf(within(fillsOf(car, known), period)),
        detail: from ?? aboutCar(car, known),
      }),
    ),
    ...parts(known, period, from),
  ].slice(0, ROWS_SHOWN)
}

/** « 84 210 km, 9 cts/km ». */
function aboutCar({ id, costNow }: Car, { readings }: Known) {
  const read = readings.find(({ carId }) => carId === id)
  const says = [read && kmText(read.km), costPerKmText(costNow)]
  return says.filter(Boolean).join(', ') || undefined
}

/** « Camille, sa part ». */
function parts(
  { shares, months }: Known,
  period: QuestionPeriod,
  from: string | null,
): AssistantRowDto[] {
  return shares.flatMap(({ id, contactId, contactName }) => {
    const cents = months
      .filter(({ shareId }) => shareId === id)
      .filter(({ month }) => isIn(month, period))
      .reduce((sum, { contactCents }) => sum + contactCents, 0)
    if (cents === 0) return []
    const part = cents < 0 ? 'votre part à lui rendre' : 'sa part'
    return [
      {
        kind: 'person' as const,
        id: contactId,
        name: contactName,
        detail: from ? `${part}, ${from}` : part,
        amountCents: Math.abs(cents),
        date: null,
      },
    ]
  })
}
const isIn = (month: string, { from, to }: QuestionPeriod) =>
  month >= monthOf(from) && month <= monthOf(to)

function facts(
  car: Car,
  readings: readonly LastReading[],
  { last, today }: { last: Fill; today: string },
): AssistantRowDto[] {
  const read = readings.find(({ carId }) => carId === car.id)
  const cost = costPerKmText(car.costNow)
  return [
    fact('last', 'Le dernier plein', {
      amountCents: last.amountCents,
      detail: dayWords(last.bookingDate, today),
    }),
    ...(read
      ? [
          fact('odometer', 'Au compteur', {
            words: kmText(read.km),
            detail: dayWords(read.readOn, today),
          }),
        ]
      : []),
    ...(cost ? [fact('cost', 'Essence', { words: cost })] : []),
  ]
}

function noFill({ details, today }: Asked, car: Car | null): Reply {
  const when = details.period ? ` ${periodWords(details.period, today)}` : ''
  const whose = car ? ` pour « ${car.name} »` : ''
  return reply('text', `Pas de plein${when}${whose}.`, {
    thing: car ? { kind: 'car', id: car.id } : ALL_CARS,
    link: linkTo(CARS),
  })
}
