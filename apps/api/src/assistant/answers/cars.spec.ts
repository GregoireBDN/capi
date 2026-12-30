import '#/load-env'
import { describe, expect, it } from 'vitest'
import {
  categoriesTable,
  contactsTable,
  fuelOdometerReadingsTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** « Des infos sur mes voitures » (#1809): the figures of Voitures. */
describe.skipIf(!process.env.DATABASE_URL)('the cars', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  /** A tank a month from August to October, 40 € then 50 €, then 60 €. */
  async function withFuel(f: Fixture) {
    const [{ id: fuel }] = await f.tx
      .insert(categoriesTable)
      .values({ slug: 'fuel', name: 'Carburant', kind: 'expense' })
      .returning({ id: categoriesTable.id })
    const tank = (day: string, amountCents: number) => ({
      accountId: f.accountId,
      bookingDate: day,
      amountCents,
      rawLabel: 'CB STATION FICTIVE',
      kind: 'expense' as const,
      categoryId: fuel,
      dedupeHash: `tank-${day}`,
    })
    const fills = await f.tx
      .insert(transactionsTable)
      .values(
        await bankRows(f.tx, [
          tank('2026-08-08', -4_000),
          tank('2026-09-09', -5_000),
          tank('2026-10-10', -6_000),
        ]),
      )
      .returning({ id: transactionsTable.id })
    return { fuel, fills: fills.map(({ id }) => id) }
  }

  /** Shared with Camille since September; the last tank in Camille's Clio. */
  async function withCars(f: Fixture) {
    const { fuel, fills } = await withFuel(f)
    const [contact] = await f.tx
      .insert(contactsTable)
      .values({ name: 'Camille Fictive' })
      .returning({ id: contactsTable.id })
    const share = await f.fuel.create(
      {
        contactId: contact.id,
        categoryIds: [fuel],
        mode: 'percent',
        contactBps: 5_000,
        startsIn: '2026-09',
      },
      NOW,
    )
    const mine = await f.fuel.addCar(share.id, {
      name: 'Scénic',
      driver: 'me',
      costPerKm: 100,
    })
    const theirs = await f.fuel.addCar(share.id, {
      name: 'Clio',
      driver: 'contact',
      costPerKm: 50,
    })
    await f.fuel.setFillCar(fills[1], mine.id)
    await f.fuel.setFillCar(fills[2], theirs.id)
    await f.tx.insert(fuelOdometerReadingsTable).values({
      transactionId: fills[1],
      carId: mine.id,
      km: 84_210,
      readOn: '1970-01-01',
    })
    return { mine, theirs, contact }
  }

  it('says the fuel of the last month that has some, and of each car', async () => {
    await withData(async (f) => {
      const { mine, theirs, contact } = await withCars(f)
      const answer = await asking(f)('donne moi des info sur mes voiture')
      expect(answer).toMatchObject({
        shape: 'figure',
        title: 'Voitures',
        amountCents: 6_000,
        caption: 'de carburant en octobre, rien encore en novembre',
        link: { page: '/settings/cars' },
      })
      expect(answer.rows).toMatchObject([
        {
          kind: 'car',
          id: mine.id,
          name: 'Scénic',
          amountCents: 0,
          detail: expect.stringMatching(/^84\s210 km, 10 cts\/km$/) as string,
        },
        { kind: 'car', id: theirs.id, amountCents: 6_000 },
        {
          kind: 'person',
          id: contact.id,
          detail: 'sa part',
          amountCents: 3_000,
        },
      ])
      expect(
        answer.chart?.months.map(({ amountCents }) => amountCents ?? 0),
      ).toEqual([0, 0, 0, 4_000, 5_000, 6_000])
    })
  })

  it('counts the months before the cars were shared as Opérations does', async () => {
    await withData(async (f) => {
      await withCars(f)
      expect(
        await asking(f)('combien me coûte ma voiture cette année'),
      ).toMatchObject({
        amountCents: 15_000,
        caption: 'de carburant en 2026',
        rows: [
          { name: 'Scénic', amountCents: 5_000, detail: 'depuis septembre' },
          { name: 'Clio', amountCents: 6_000, detail: 'depuis septembre' },
          { name: 'Camille Fictive', detail: 'sa part, depuis septembre' },
        ],
      })
      // Nobody knows which car it was then.
      expect(
        await asking(f)('combien a coûté ma voiture en août'),
      ).toMatchObject({ amountCents: 4_000, rows: [] })
    })
  })

  it('knows one car by its name, or by who drives it', async () => {
    await withData(async (f) => {
      const { mine, theirs } = await withCars(f)
      const ask = asking(f)
      const answer = await ask('parle-moi de la Scenic')
      expect(answer).toMatchObject({
        title: 'Scénic',
        thing: { kind: 'car', id: mine.id },
        amountCents: 5_000,
        caption: 'de carburant en septembre, rien encore en novembre',
        read: { unused: [], unknown: null },
      })
      expect(answer.rows).toMatchObject([
        {
          name: 'Le dernier plein',
          amountCents: 5_000,
          detail: '9 septembre',
        },
        {
          name: 'Au compteur',
          words: expect.stringMatching(/^84\s210 km$/) as string,
          detail: '9 septembre',
        },
        { name: 'Essence', words: '10 cts/km' },
      ])
      expect(await ask('la voiture de Camille')).toMatchObject({
        title: 'Clio',
        thing: { id: theirs.id },
      })
      // Its days start where the cars are shared.
      expect(await ask('la Clio cette année')).toMatchObject({
        amountCents: 6_000,
        caption: 'de carburant depuis le 1er septembre',
      })
      expect(await ask('la Clio en août')).toMatchObject({
        shape: 'text',
        title: 'Pas de plein en août pour « Clio ».',
      })
    })
  })

  it('reads the odometer, the cost of a km, and which one costs the most', async () => {
    await withData(async (f) => {
      await withCars(f)
      const ask = asking(f)
      expect(await ask('le compteur de ma voiture')).toMatchObject({
        title: 'Scénic',
        words: expect.stringMatching(/^84\s210 km$/) as string,
        caption: 'au compteur, le 9 septembre',
        rows: [],
      })
      expect(await ask('combien consomme ma voiture')).toMatchObject({
        title: 'Scénic',
        words: '10 cts/km',
        rows: [{ name: 'Clio', words: '5 cts/km', amountCents: null }],
      })
      expect(await ask('quelle voiture coûte le plus cher')).toMatchObject({
        title: 'Clio',
        amountCents: 6_000,
        rows: [{ name: 'Scénic', amountCents: 0 }],
      })
    })
  })

  it('is the fuel of Opérations without a car in Voitures', async () => {
    await withData(async (f) => {
      const { fuel } = await withFuel(f)
      expect(await asking(f)('des infos sur ma voiture')).toMatchObject({
        title: 'Carburant',
        thing: { kind: 'category', id: fuel },
        amountCents: 6_000,
        caption: 'dépensés en octobre, rien encore en novembre',
      })
    })
  })
})
