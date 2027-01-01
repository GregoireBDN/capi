import { Injectable } from '@nestjs/common'
import { monthOf } from '#/common/calendar'
import { FuelService, tripCents } from '#/fuel'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { CARS, type Car, carsOf, type Share } from '../answers/car-costs'
import { ofMonthWords } from '../answers/period-words'
import { readName } from '../reading/names'
import { type Draft, newDraft } from './draft'
import { kmSaid } from './km-said'
import { isToCome } from './money-said'
import { dayOf } from './new-entry'
import { prepared } from './prepared'
import { Said } from './said'

type Habit = Share['habits'][number]

const OFFERED = 4

const A_CAR = '(?:voitures?|autos?|bagnoles?|caisses?|vehicules?)'
const MY_CAR = new RegExp(String.raw`\b(?:ma|mon|notre) ${A_CAR}\b`)
const THEIR_CAR = new RegExp(
  String.raw`\b(?:sa|son|leur) ${A_CAR}\b|\b${A_CAR} (?:de|d) (?!location)`,
)
/** « Pour Léa », « Léa a pris la voiture »: with the user's. */
const FOR_THEM = /\bpour \S+|\ba (?:fait|pris|roule|conduit|emprunte|utilise)\b/
const BY_ME = /\b(?:j ai|on a|je) (?:fait|pris|roule|conduit|emprunte)\b/

/** Whose car it was: the other one owes the trip. */
function driverSaid(said: Said): Car['driver'] | null {
  if (said.says(MY_CAR)) return 'me'
  if (said.says(THEIR_CAR)) return 'contact'
  return said.says(FOR_THEM) && !said.says(BY_ME) ? 'me' : null
}

/**
 * A trip in the other one's car, prepared from a sentence (#1936): « note
 * 120 km pour Léa ». The user saves it, as « Trajets » does.
 */
@Injectable()
export class TripDrafts {
  constructor(private readonly fuel: FuelService) {}

  readonly answers: Answers = { fuel_trip: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    const { shares } = await this.fuel.list(asked.now)
    if (shares.length === 0)
      return reply('text', 'Pas encore de trajet partagé.', {
        link: linkTo(CARS),
      })
    const said = Said.of(asked.question)
    if (!asked.draft && !asked.details.period && isToCome(said, asked.today))
      return reply('text', 'Un trajet se note une fois fait.')
    const draft = asked.draft ?? read(asked, shares)
    const person = asked.known.people.find(({ id }) => id === draft.personId)
    const share =
      shares.length === 1 && !person
        ? shares[0]
        : shares.find(({ contactId }) => contactId === draft.personId)
    if (share) return this.ofShare(draft, share, asked)
    if (person)
      return reply('text', `Pas de voiture partagée avec ${person.name}.`, {
        link: linkTo(CARS),
      })
    return reply('text', 'Avec qui ?', {
      draft: { ...draft, asks: 'person' },
      followUps: shares.slice(0, OFFERED).map(({ contactName }) => contactName),
    })
  }

  private async ofShare(
    draft: Draft,
    share: Share,
    asked: Asked,
  ): Promise<Reply> {
    if (share.mode === 'percent' || share.mode === 'half')
      return reply(
        'text',
        `Avec ${share.contactName}, l’essence se partage sans compter les trajets.`,
        { link: linkTo(CARS) },
      )
    const isUsual = share.mode === 'per_km'
    const going: Draft = {
      ...draft,
      personId: share.contactId,
      ...(isUsual
        ? { habitId: habitOf(share, draft, asked)?.id ?? null }
        : { carId: carOf(share, draft, asked)?.id ?? null }),
    }
    const missing = isUsual
      ? whichHabit(going, share)
      : whatMisses(going, share)
    if (missing) return missing
    if (!going.date)
      return reply('text', 'Quel jour ?', {
        draft: { ...going, asks: 'day' },
        followUps: ['Aujourd’hui', 'Hier'],
      })
    const month = monthOf(going.date)
    const months = await this.fuel.months(share.id, asked.now)
    if (months.some((one) => one.month === month && one.written))
      return reply(
        'text',
        `L’essence ${ofMonthWords(month, asked.today)} est déjà partagée.`,
        { link: linkToThing(share.contactName, `/owed/${share.contactId}`) },
      )
    return ready(going, share)
  }
}

function read(asked: Asked, shares: readonly Share[]): Draft {
  const { details, today, question } = asked
  const owner = shares.find(({ cars }) =>
    cars.some(({ id }) => id === details.carId),
  )
  return newDraft('trip', {
    personId: details.personId ?? owner?.contactId ?? null,
    carId: details.carId,
    km: kmSaid(question),
    date: dayOf(asked, today),
  })
}

function carOf(
  { cars }: Share,
  { carId }: Draft,
  { question }: Asked,
): Car | undefined {
  const named = cars.find(({ id }) => id === carId)
  if (named) return named
  const driver = driverSaid(Said.of(question))
  const theirs = cars.filter((car) => car.driver === driver)
  return theirs.length === 1
    ? theirs[0]
    : (readName(question, cars) ?? undefined)
}

/** The first thing missing of a trip in one of the cars. */
function whatMisses(draft: Draft, share: Share): Reply | null {
  const cars = carsOf([share])
  if (cars.length === 0)
    return reply('text', 'Ajoutez d’abord une voiture.', {
      link: linkTo(CARS),
    })
  if (draft.km === null)
    return reply('text', 'Combien de km ?', {
      draft: { ...draft, asks: 'km' },
    })
  return draft.carId
    ? null
    : reply('text', 'Quelle voiture ?', {
        draft: { ...draft, asks: 'car' },
        followUps: cars.slice(0, OFFERED).map(({ name }) => name),
      })
}

/** « Boulot », or « Boulot, moi » while each of them has one. */
function habitName({ name, driver, id }: Habit, share: Share): string {
  const isTwice = share.habits.some(
    (other) => other.id !== id && other.name === name,
  )
  if (!isTwice) return name
  return `${name}, ${driver === 'me' ? 'moi' : share.contactName}`
}

/** « Au km »: one of their usual trips, by its name or its km. */
function habitOf(share: Share, draft: Draft, { question }: Asked) {
  const { habits } = share
  const chosen = habits.find(({ id }) => id === draft.habitId)
  if (chosen) return chosen
  const named = readName(
    question,
    habits
      .filter((habit) => readName(question, [habit]))
      .map((habit) => ({ ...habit, name: habitName(habit, share) })),
  )
  // « 50 km pour le boulot », which is 45 km each time: it is asked.
  if (named && (draft.asks === 'habit' || (draft.km ?? named.km) === named.km))
    return named
  const asFar = habits.filter(({ km }) => km === draft.km)
  return !named && asFar.length === 1 ? asFar[0] : undefined
}

function whichHabit(draft: Draft, share: Share): Reply | null {
  const { habits } = share
  if (draft.habitId) return null
  return habits.length === 0
    ? reply('text', 'Ajoutez d’abord un trajet habituel.', {
        link: linkTo(CARS),
      })
    : reply('text', 'Quel trajet habituel ?', {
        draft: { ...draft, asks: 'habit' },
        followUps: habits
          .slice(0, OFFERED)
          .map((habit) => habitName(habit, share)),
      })
}

function ready(draft: Draft, share: Share): Reply {
  const habit = share.habits.find(({ id }) => id === draft.habitId)
  const car = share.cars.find(({ id }) => id === (habit?.carId ?? draft.carId))
  const km = habit?.km ?? draft.km!
  const isTheirs = habit
    ? habit.driver === 'contact'
    : // The other one's car is the one taken.
      car?.driver === 'me'
  const name =
    habit?.name ?? (isTheirs ? `Trajet de ${share.contactName}` : 'Mon trajet')
  const cents =
    car && !habit
      ? tripCents({
          km,
          costPerKm: car.costPerKm,
          borrower: isTheirs ? 'contact' : 'me',
        })
      : 0
  return reply('text', name, {
    thing: car ? { kind: 'car', id: car.id } : null,
    draft: { ...draft, asks: null },
    link: linkToThing(share.contactName, `/owed/${share.contactId}`),
    prepared: prepared({
      kind: 'trip',
      name,
      fuelShareId: share.id,
      carId: car?.id ?? null,
      carName: car?.name ?? null,
      habitId: habit?.id ?? null,
      km,
      amountCents: cents || null,
      date: draft.date,
      shares: [
        {
          personId: share.contactId,
          name: share.contactName,
          amountCents: cents,
        },
      ],
    }),
  })
}
