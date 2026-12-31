import { costPerKmText, kmText } from '@capi/shared/fuel'
import type { FuelService, LastReading } from '#/fuel'
import type { AssistantRowDto } from '../dto/reply.dto'
import { linkTo, reply, type Reply, ROWS_SHOWN } from './answer'
import { dayWords } from './period-words'

export type Share = Awaited<ReturnType<FuelService['list']>>['shares'][number]
export type Car = Share['cars'][number]

export const CARS = '/settings/cars'
/** Their mark, as each one's. */
export const ALL_CARS = { kind: 'car', id: CARS } as const

export const carRow = (
  { id, name }: Pick<Car, 'id' | 'name'>,
  says: Partial<AssistantRowDto>,
): AssistantRowDto => ({
  kind: 'car',
  id,
  name,
  amountCents: null,
  date: null,
  ...says,
})

/** The cars of some shares, the user's own first. */
export const carsOf = (shares: readonly Share[]): Car[] =>
  shares
    .flatMap(({ cars }) => cars)
    .sort((a, b) => Number(b.driver === 'me') - Number(a.driver === 'me'))

interface Told {
  readonly car: Car
  readonly words: string
  readonly caption: string
}

/** The first car's as the figure, the others under it. */
function oneByOne(told: readonly Told[], empty: string): Reply {
  const [first, ...others] = told
  if (!first) return reply('text', empty, { link: linkTo(CARS) })
  return reply('figure', first.car.name, {
    thing: { kind: 'car', id: first.car.id },
    words: first.words,
    caption: first.caption,
    rows: others
      .slice(0, ROWS_SHOWN)
      .map(({ car, words }) => carRow(car, { words })),
    link: linkTo(CARS),
  })
}

/** « Combien coûte un kilomètre », « combien consomme la Clio ». */
export const costs = (cars: readonly Car[]): Reply =>
  oneByOne(
    cars.flatMap((car) => {
      const words = costPerKmText(car.costNow)
      return words ? [{ car, words, caption: 'd’essence' }] : []
    }),
    'Pas encore assez de pleins pour le savoir.',
  )

/** « Le compteur de ma voiture »: as it was read last. */
export const odometers = (
  cars: readonly Car[],
  readings: readonly LastReading[],
  today: string,
): Reply =>
  oneByOne(
    cars.flatMap((car) => {
      const read = readings.find(({ carId }) => carId === car.id)
      return read
        ? [
            {
              car,
              words: kmText(read.km),
              caption: `au compteur, le ${dayWords(read.readOn, today)}`,
            },
          ]
        : []
    }),
    'Le compteur n’a pas encore été noté.',
  )
