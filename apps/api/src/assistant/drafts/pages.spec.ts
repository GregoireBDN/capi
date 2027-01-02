import '#/load-env'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  balanceSnapshotsTable,
  carsTable,
  categoriesTable,
  contactsTable,
  fuelHabitsTable,
  fuelMonthsTable,
  fuelSharesTable,
  fuelTripsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import type { AssistantService } from '../assistant.service'
import { assistantSpec, NOW } from '../testing/with-assistant'

type Fixture = Parameters<Parameters<ReturnType<typeof assistantSpec>>[0]>[0]
type Tx = Fixture['tx']

/** Says one thing after the other, each with the draft it got back. */
async function say(assistant: AssistantService, ...messages: string[]) {
  let reply = await assistant.ask({ question: messages[0] }, NOW)
  for (const question of messages.slice(1))
    reply = await assistant.ask(
      {
        question,
        previous: reply.about ?? undefined,
        draft: reply.draft ?? undefined,
      },
      NOW,
    )
  return reply
}

/** Every table these sentences could have written in. */
const counted = async (tx: Tx) =>
  JSON.stringify(
    await Promise.all(
      [
        transactionsTable,
        receivablesTable,
        recurringItemsTable,
        fuelTripsTable,
        balanceSnapshotsTable,
        contactsTable,
      ].map((table) => tx.select().from(table)),
    ),
  )

async function category(
  tx: Tx,
  name: string,
  slug: string,
  kind: 'expense' | 'income' = 'expense',
) {
  const [{ id }] = await tx
    .insert(categoriesTable)
    .values({ slug, name, kind })
    .returning({ id: categoriesTable.id })
  return id
}

describe.skipIf(!process.env.DATABASE_URL)('A subscription that stops', () => {
  const withData = assistantSpec()

  async function withItems({ tx, accountId }: Fixture) {
    const item = (name: string, nextExpectedDate: string) => ({
      accountId,
      merchantKey: name.toUpperCase(),
      direction: 'debit' as const,
      name,
      cadence: 'monthly' as const,
      amountType: 'fixed' as const,
      typicalAmountCents: 1_349,
      confidence: 1,
      lastSeenDate: '2026-11-05',
      nextExpectedDate,
      status: 'confirmed' as const,
      isSubscription: true,
      isFixedCost: true,
    })
    return tx
      .insert(recurringItemsTable)
      .values([
        item('Filmoteca', '2026-12-05'),
        item('Gymo 2,99 €', '2026-12-10'),
      ])
      .returning({ id: recurringItemsTable.id })
  }

  it('ends after its next payment, as its page does', async () => {
    await withData(async (f) => {
      const [{ id }] = await withItems(f)
      const before = await counted(f.tx)
      const reply = await say(f.assistant, 'j’ai résilié Filmoteca')
      expect(reply.prepared).toMatchObject({
        kind: 'cancellation',
        name: 'Filmoteca',
        itemId: id,
        amountCents: 1_349,
        cadence: 'monthly',
        dueDate: '2026-12-06',
        date: '2026-12-05',
      })
      expect(reply.followUps).toEqual(['Aujourd’hui'])
      expect(await counted(f.tx)).toBe(before)
    })
  })

  it('ends another day once said', async () => {
    await withData(async (f) => {
      await withItems(f)
      const first = 'résilie Filmoteca'
      const today = await say(f.assistant, first, 'Aujourd’hui')
      expect(today.prepared).toMatchObject({
        dueDate: '2026-11-21',
        date: null,
      })
      expect(today.followUps).toEqual(['Après l’échéance'])
      expect(
        (await say(f.assistant, first, 'Aujourd’hui', 'Après l’échéance'))
          .prepared?.dueDate,
      ).toBe('2026-12-06')
      expect(
        (await say(f.assistant, first, 'Aujourd’hui', 'après le prochain'))
          .prepared?.dueDate,
      ).toBe('2026-12-06')
      expect(
        (await say(f.assistant, 'j’arrête Filmoteca le 15 janvier')).prepared,
      ).toMatchObject({ dueDate: '2027-01-15', date: '2026-12-05' })
    })
  })

  it('asks which one', async () => {
    await withData(async (f) => {
      const [, { id }] = await withItems(f)
      const first = 'résilie mon abonnement'
      const asked = await say(f.assistant, first)
      expect(asked).toMatchObject({
        title: 'Quel abonnement ?',
        draft: { kind: 'cancellation', asks: 'subscription' },
      })
      expect([...asked.followUps].sort()).toEqual(['Filmoteca', 'Gymo 2,99 €'])
      expect((await say(f.assistant, first, 'Gymo')).prepared?.itemId).toBe(id)
    })
  })

  it('is saved as it was prepared, and then said to be', async () => {
    await withData(async (f) => {
      await withItems(f)
      const { prepared } = await say(
        f.assistant,
        'résilie Filmoteca aujourd’hui',
      )
      await f.recurring.update(
        prepared!.itemId!,
        { endedOn: prepared!.dueDate },
        '2026-11-21',
      )
      expect(await say(f.assistant, 'résilie Filmoteca')).toMatchObject({
        title: 'Filmoteca est déjà résilié.',
        prepared: null,
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('An operation, filed', () => {
  const withData = assistantSpec()

  it('goes where it is said, the newest one of that shop', async () => {
    await withData(async (f) => {
      const leisure = await category(f.tx, 'Loisirs', 'leisure')
      const before = await counted(f.tx)
      const reply = await say(f.assistant, 'mets Superette Test en loisirs')
      expect(reply.prepared).toMatchObject({
        kind: 'filing',
        categoryId: leisure,
        categoryName: 'Loisirs',
        beforeName: 'Courses',
        amountCents: 4_250,
        isMoneyIn: false,
        date: '2026-11-05',
      })
      expect(reply.followUps).toHaveLength(1)
      const other = await say(
        f.assistant,
        'mets Superette Test en loisirs',
        reply.followUps[0],
      )
      expect(other.prepared).toMatchObject({
        date: '2026-10-04',
        categoryId: leisure,
      })
      expect(await counted(f.tx)).toBe(before)
    })
  })

  it.each([
    ['classe les courses du 12 novembre dans loisirs', '2026-11-12'],
    ['mets la dépense de 15 € en loisirs', '2026-11-12'],
    ['change Superette Test du 4 octobre en loisirs', '2026-10-04'],
  ])('%s', async (question, date) => {
    await withData(async (f) => {
      const categoryId = await category(f.tx, 'Loisirs', 'leisure')
      expect((await say(f.assistant, question)).prepared).toMatchObject({
        date,
        categoryId,
      })
    })
  })

  it('asks where, then which one', async () => {
    await withData(async (f) => {
      const leisure = await category(f.tx, 'Loisirs', 'leisure')
      const where = 'classe l’opération Superette Test'
      expect(await say(f.assistant, where)).toMatchObject({
        title: 'Dans quelle catégorie ?',
        followUps: ['Loisirs'],
        draft: { asks: 'category' },
      })
      expect((await say(f.assistant, where, 'Loisirs')).prepared).toMatchObject(
        { categoryId: leisure, date: '2026-11-05' },
      )
      const which = 'mets une opération en loisirs'
      const asked = await say(f.assistant, which)
      expect(asked.title).toBe('Quelle opération ?')
      expect(
        (await say(f.assistant, which, asked.followUps[1])).prepared,
      ).toMatchObject({ categoryId: leisure, date: '2026-11-05' })
    })
  })

  it('takes another category, and none it is in already', async () => {
    await withData(async (f) => {
      await category(f.tx, 'Loisirs', 'leisure')
      const gifts = await category(f.tx, 'Cadeaux', 'gifts')
      expect(
        (
          await say(
            f.assistant,
            'mets Superette Test en loisirs',
            'plutôt en cadeaux',
          )
        ).prepared,
      ).toMatchObject({ categoryId: gifts, date: '2026-11-05' })
      expect(
        await say(f.assistant, 'mets Superette Test en courses'),
      ).toMatchObject({ title: 'C’est déjà dans Courses.', prepared: null })
    })
  })

  it('leaves the rules and the whole list to their pages', async () => {
    await withData(async (f) => {
      await category(f.tx, 'Loisirs', 'leisure')
      expect(
        await say(f.assistant, 'mets toujours Superette Test en loisirs'),
      ).toMatchObject({ prepared: null, link: { page: '/rules' } })
      expect(await say(f.assistant, 'classe mes opérations')).toMatchObject({
        prepared: null,
        link: { page: '/todo' },
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('A trip, noted', () => {
  const withData = assistantSpec()

  async function withCars(
    { tx, contacts }: Fixture,
    mode: 'own_car' | 'per_km' | 'half' = 'own_car',
  ) {
    const lea = await contacts.createContact({ name: 'Léa' })
    const [{ id: shareId }] = await tx
      .insert(fuelSharesTable)
      .values({ contactId: lea.id, mode, startsOn: '2026-09-01' })
      .returning({ id: fuelSharesTable.id })
    const [mine, theirs] = await tx
      .insert(carsTable)
      .values([
        { shareId, name: 'Scénic', driver: 'me', costPerKm: 80 },
        { shareId, name: 'Clio', driver: 'contact', costPerKm: 65 },
      ])
      .returning({ id: carsTable.id })
    return { lea, shareId, mine, theirs }
  }

  it('is hers in the user’s car, at its cost', async () => {
    await withData(async (f) => {
      const { lea, shareId, mine } = await withCars(f)
      const before = await counted(f.tx)
      const reply = await say(f.assistant, 'note 120 km pour Léa hier')
      expect(reply.prepared).toMatchObject({
        kind: 'trip',
        name: 'Trajet de Léa',
        fuelShareId: shareId,
        carId: mine.id,
        carName: 'Scénic',
        km: 120,
        amountCents: 960,
        date: '2026-11-20',
        shares: [{ personId: lea.id }],
      })
      expect(await counted(f.tx)).toBe(before)
      await f.fuel.addTrip(
        shareId,
        { carId: mine.id, km: 120, tripOn: '2026-11-20' },
        NOW,
      )
      const [month] = (await f.fuel.months(shareId, NOW)).filter(
        ({ trips }) => trips.length > 0,
      )
      expect(month.trips[0]).toMatchObject({ cents: 960, borrower: 'contact' })
    })
  })

  it.each([
    ['j’ai fait 45 km avec la voiture de Léa', 'Clio', 'Mon trajet', 45],
    ['Léa a pris ma voiture pour 1 200 km', 'Scénic', 'Trajet de Léa', 1_200],
    ['note un trajet de 30 kilomètres avec la Clio', 'Clio', 'Mon trajet', 30],
    ['note cent vingt kilomètres pour Léa', 'Scénic', 'Trajet de Léa', 120],
  ])('%s', async (question, carName, name, km) => {
    await withData(async (f) => {
      await withCars(f)
      expect((await say(f.assistant, question)).prepared).toMatchObject({
        carName,
        name,
        km,
        date: '2026-11-21',
      })
    })
  })

  it('asks how far, then in which car', async () => {
    await withData(async (f) => {
      await withCars(f)
      const first = 'note un trajet'
      expect((await say(f.assistant, first)).title).toBe('Combien de km ?')
      expect(await say(f.assistant, first, '80')).toMatchObject({
        title: 'Quelle voiture ?',
        followUps: ['Scénic', 'Clio'],
      })
      expect(
        (await say(f.assistant, first, '80', 'Clio')).prepared,
      ).toMatchObject({ km: 80, carName: 'Clio' })
      expect(
        (await say(f.assistant, first, '80', 'Clio', 'plutôt 95 km')).prepared,
      ).toMatchObject({ km: 95, carName: 'Clio', amountCents: 618 })
    })
  })

  it('refuses a month already shared out', async () => {
    await withData(async (f) => {
      const { shareId } = await withCars(f)
      await f.tx.insert(fuelMonthsTable).values({
        shareId,
        month: '2026-10-01',
        mode: 'own_car',
        potCents: 0,
        contactCents: 0,
      })
      expect(
        await say(f.assistant, 'note 120 km pour Léa le 12 octobre'),
      ).toMatchObject({
        title: 'L’essence d’octobre est déjà partagée.',
        prepared: null,
      })
    })
  })

  it('is one more of the usual ones « Au km »', async () => {
    await withData(async (f) => {
      const { shareId, mine } = await withCars(f, 'per_km')
      const [{ id }] = await f.tx
        .insert(fuelHabitsTable)
        .values({
          shareId,
          name: 'Bureau',
          driver: 'me',
          carId: mine.id,
          km: 45,
          timesPerMonth: 8,
        })
        .returning({ id: fuelHabitsTable.id })
      expect(
        (await say(f.assistant, 'j’ai fait 45 km pour le boulot')).prepared,
      ).toMatchObject({ habitId: id, km: 45, name: 'Bureau' })
      expect(await say(f.assistant, 'note 120 km pour Léa')).toMatchObject({
        title: 'Quel trajet habituel ?',
        followUps: ['Bureau'],
      })
      expect(
        (await say(f.assistant, 'note 120 km pour Léa', 'Bureau')).prepared,
      ).toMatchObject({ habitId: id, km: 45 })
      // One of the same name for each of them: whose is asked.
      const [theirs] = await f.tx
        .insert(fuelHabitsTable)
        .values({
          shareId,
          name: 'Bureau',
          driver: 'contact',
          carId: mine.id,
          km: 30,
          timesPerMonth: 4,
        })
        .returning({ id: fuelHabitsTable.id })
      const first = 'note un trajet pour le bureau'
      const asked = await say(f.assistant, first)
      expect([...asked.followUps].sort()).toEqual([
        'Bureau, Léa',
        'Bureau, moi',
      ])
      expect(
        (await say(f.assistant, first, 'Bureau, Léa')).prepared,
      ).toMatchObject({ habitId: theirs.id, km: 30 })
    })
  })

  it('says when the trips do not count', async () => {
    await withData(async (f) => {
      await withCars(f, 'half')
      expect(await say(f.assistant, 'note 120 km pour Léa')).toMatchObject({
        title: 'Avec Léa, l’essence se partage sans compter les trajets.',
        prepared: null,
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('A value, typed', () => {
  const withData = assistantSpec()

  async function withSavingsPlan({ accounts, investments }: Fixture) {
    const { id } = await accounts.create({
      name: 'PEE',
      type: 'employee_savings',
    })
    await investments.upsert(
      id,
      '2026-10-31',
      { valueCents: 1_150_000, contributionsCents: 1_000_000 },
      NOW,
    )
    return id
  }

  it('says what it was, and keeps what was paid into it', async () => {
    await withData(async (f) => {
      const id = await withSavingsPlan(f)
      const before = await counted(f.tx)
      const reply = await say(f.assistant, 'mon PEE vaut 12 000,50 €')
      expect(reply.prepared).toMatchObject({
        kind: 'value',
        name: 'PEE',
        accountId: id,
        amountCents: 1_200_050,
        beforeCents: 1_150_000,
        date: '2026-11-21',
        contributionsCents: 1_000_000,
        note: null,
      })
      expect(await counted(f.tx)).toBe(before)
      const { amountCents, contributionsCents, note, date } = reply.prepared!
      await f.investments.upsert(
        id,
        date!,
        { valueCents: amountCents!, contributionsCents, note },
        NOW,
      )
      expect(await f.investments.performance(id, NOW)).toMatchObject({
        contributionsCents: 1_000_000,
      })
    })
  })

  it('keeps the note of a day that has a value already', async () => {
    await withData(async (f) => {
      const id = await withSavingsPlan(f)
      await f.investments.upsert(
        id,
        '2026-11-20',
        { valueCents: 1_160_000, contributionsCents: 900_000, note: 'Relevé' },
        NOW,
      )
      expect(
        (await say(f.assistant, 'hier mon PEE valait 11 700 €')).prepared,
      ).toMatchObject({
        beforeCents: 1_160_000,
        contributionsCents: 900_000,
        note: 'Relevé',
        date: '2026-11-20',
      })
    })
  })

  it.each([
    ['mon PEE est passé de 11 500 € à 12 000 €', 1_200_000],
    ['mon PEE est à 12 000 €', 1_200_000],
    ['mets à jour mon PEE à 12 300 €', 1_230_000],
  ])('%s', async (question, amountCents) => {
    await withData(async (f) => {
      await withSavingsPlan(f)
      expect((await say(f.assistant, question)).prepared).toMatchObject({
        amountCents,
      })
    })
  })

  it('asks how much, then takes another day', async () => {
    await withData(async (f) => {
      await withSavingsPlan(f)
      const first = 'mets à jour mon PEE'
      expect((await say(f.assistant, first)).title).toBe('Combien vaut-il ?')
      expect(
        (await say(f.assistant, first, '12 000', 'hier')).prepared,
      ).toMatchObject({ amountCents: 1_200_000, date: '2026-11-20' })
    })
  })

  it.each([
    ['PEA', 'brokerage', 'mon PEA vaut 12 000 €'],
    ['Compte-titres', 'securities', 'mets mon compte-titres à 12 000 €'],
  ] as const)(
    'leaves a %s to its titles (#1955)',
    async (name, type, question) => {
      await withData(async (f) => {
        const { id } = await f.accounts.create({ name, type })
        const reply = await say(f.assistant, question)
        expect(reply.prepared).toBeNull()
        expect(reply.title).toBe('Sa valeur vient de ses titres.')
        expect(reply.link).toMatchObject({ page: `/accounts/${id}` })
      })
    },
  )

  it.each([
    'j’ai versé 200 € sur mon PEE',
    'mon PEE a gagné 300 €',
    'mon compte courant vaut 500 €',
    'mon portefeuille vaut 500 €',
  ])('takes no other sum for one: %s', async (question) => {
    await withData(async (f) => {
      await withSavingsPlan(f)
      await f.accounts.create({ name: 'Portefeuille', type: 'crypto' })
      const { prepared } = await say(f.assistant, question)
      expect(prepared?.kind === 'value' ? prepared : null).toBeNull()
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('What someone paid', () => {
  const withData = assistantSpec()

  async function withPeople({ contacts }: Fixture) {
    const lea = await contacts.createContact({ name: 'Léa' })
    const hugo = await contacts.createContact({ name: 'Hugo' })
    return { lea, hugo }
  }

  it('is all the user’s, on no account', async () => {
    await withData(async (f) => {
      const { hugo } = await withPeople(f)
      const before = await counted(f.tx)
      const { prepared } = await say(
        f.assistant,
        'Hugo a payé 40 € de courses pour moi hier',
      )
      expect(prepared).toMatchObject({
        kind: 'debt',
        name: 'Courses',
        label: null,
        categoryId: f.groceries,
        accountId: null,
        amountCents: 4_000,
        billCents: 4_000,
        date: '2026-11-20',
        shares: [{ personId: hugo.id, name: 'Hugo', amountCents: 4_000 }],
      })
      expect(await counted(f.tx)).toBe(before)
      await f.owed.createDebt(
        {
          contactId: hugo.id,
          billCents: prepared!.billCents!,
          partCents: prepared!.amountCents!,
          categoryId: prepared!.categoryId!,
          bookingDate: prepared!.date!,
        },
        NOW,
      )
      expect((await f.contacts.getContact(hugo.id)).iOweCents).toBe(4_000)
    })
  })

  it('asks what it was for, and how much of it', async () => {
    await withData(async (f) => {
      const { hugo } = await withPeople(f)
      expect(await say(f.assistant, 'je dois 20 € à Hugo')).toMatchObject({
        title: 'Dans quelle catégorie ?',
        draft: { kind: 'debt', personId: hugo.id, amountCents: 2_000 },
      })
      expect(
        (await say(f.assistant, 'je dois 20 € à Hugo', 'courses')).prepared,
      ).toMatchObject({ amountCents: 2_000, billCents: 2_000 })
      const ours = 'Hugo a payé 45,01 € de courses pour nous'
      expect((await say(f.assistant, ours)).title).toBe('Combien pour vous ?')
      expect(
        (await say(f.assistant, ours, 'La moitié')).prepared,
      ).toMatchObject({ amountCents: 2_250, billCents: 4_501 })
      expect((await say(f.assistant, ours, '12 €')).prepared).toMatchObject({
        amountCents: 1_200,
        billCents: 4_501,
      })
    })
  })

  it.each([
    ['Hugo a payé 60 € de courses, je lui dois la moitié', 3_000, 6_000],
    ['Hugo a payé 60 € de courses, je lui dois 15 €', 1_500, 6_000],
    ['Hugo m’a avancé 25 € de courses', 2_500, 2_500],
    ['Hugo a payé 60 € de courses pour nous deux', 3_000, 6_000],
    ['Hugo a payé 60 € de courses pour nous trois', 2_000, 6_000],
  ])('%s', async (question, amountCents, billCents) => {
    await withData(async (f) => {
      const { hugo } = await withPeople(f)
      expect((await say(f.assistant, question)).prepared).toMatchObject({
        kind: 'debt',
        amountCents,
        billCents,
        shares: [{ personId: hugo.id }],
      })
    })
  })

  it('takes any name as it is written, and leaves it out of what it was', async () => {
    await withData(async (f) => {
      const sam = await f.contacts.createContact({ name: 'Sam (+1' })
      expect(
        (await say(f.assistant, 'je dois 12 € de sushis à Sam', 'courses'))
          .prepared,
      ).toMatchObject({
        name: 'Sushis',
        amountCents: 1_200,
        shares: [{ personId: sam.id }],
      })
    })
  })

  it('takes someone new, and asks who otherwise', async () => {
    await withData(async (f) => {
      const { lea } = await withPeople(f)
      expect(
        (await say(f.assistant, 'Zoé a payé 40 € de courses pour moi'))
          .prepared,
      ).toMatchObject({
        name: 'Courses',
        shares: [{ personId: null, name: 'Zoé', amountCents: 4_000 }],
      })
      const first = 'on m’a avancé 40 € de courses'
      expect((await say(f.assistant, first)).title).toBe('Qui a payé ?')
      expect(
        (await say(f.assistant, first, 'Léa')).prepared?.shares,
      ).toMatchObject([{ personId: lea.id }])
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('Shared with several people', () => {
  const withData = assistantSpec()
  const names = ['Léa', 'Hugo', 'Camille']

  async function withPeople({ contacts }: Fixture) {
    for (const name of names) await contacts.createContact({ name })
  }
  const parts = async (f: Fixture, ...messages: string[]) =>
    ((await say(f.assistant, ...messages)).prepared?.shares ?? []).map(
      ({ name, amountCents }) => [name, amountCents],
    )

  it.each([
    [
      'partage les courses du 5 novembre avec Léa et Hugo',
      [
        ['Léa', 1_417],
        ['Hugo', 1_417],
      ],
    ],
    [
      'partage les courses du 5 novembre avec Léa, Hugo et Camille',
      [
        ['Léa', 1_062],
        ['Hugo', 1_062],
        ['Camille', 1_062],
      ],
    ],
    [
      'partage les courses du 5 novembre avec Hugo et Léa, 10 € chacun',
      [
        ['Hugo', 1_000],
        ['Léa', 1_000],
      ],
    ],
    [
      'Léa et Hugo me doivent 15,01 € pour les courses du 5 novembre',
      [
        ['Léa', 751],
        ['Hugo', 750],
      ],
    ],
    [
      'Léa et Hugo me doivent la moitié des courses du 5 novembre',
      [
        ['Léa', 1_063],
        ['Hugo', 1_062],
      ],
    ],
    ['Léa me doit le tiers des courses du 5 novembre', [['Léa', 1_417]]],
    [
      'j’ai payé 30 € de courses, partage avec Léa et Hugo',
      [
        ['Léa', 1_000],
        ['Hugo', 1_000],
      ],
    ],
    [
      'partage les courses du 5 novembre avec Léa et Zoé',
      [
        ['Léa', 1_417],
        ['Zoé', 1_417],
      ],
    ],
  ])('%s', async (question, expected) => {
    await withData(async (f) => {
      await withPeople(f)
      const before = await counted(f.tx)
      expect(await parts(f, question)).toEqual(expected)
      expect(await counted(f.tx)).toBe(before)
    })
  })

  it('adds one, drops one, or takes others', async () => {
    await withData(async (f) => {
      await withPeople(f)
      const first = 'partage les courses du 12 novembre avec Léa'
      const both = [
        ['Léa', 500],
        ['Hugo', 500],
      ]
      expect(await parts(f, first, 'et Hugo aussi')).toEqual(both)
      expect(await parts(f, first, 'ajoute Hugo')).toEqual(both)
      expect(await parts(f, first, 'et Hugo aussi', 'sans Léa')).toEqual([
        ['Hugo', 750],
      ])
      expect(await parts(f, first, 'plutôt avec Hugo et Camille')).toEqual([
        ['Hugo', 500],
        ['Camille', 500],
      ])
      expect(
        await parts(f, 'partage les courses du 12 novembre', 'Léa et Hugo'),
      ).toEqual(both)
    })
  })

  it('never takes more than the expense', async () => {
    await withData(async (f) => {
      await withPeople(f)
      expect(
        (
          await say(
            f.assistant,
            'partage les courses du 12 novembre avec Léa et Hugo, 10 € chacun',
          )
        ).title,
      ).toBe('C’est plus que la dépense. Combien pour Léa et Hugo ?')
    })
  })

  it('asks who, when two contacts have that name', async () => {
    await withData(async (f) => {
      await f.contacts.createContact({ name: 'Léa Martin' })
      await f.contacts.createContact({ name: 'Léa Petit' })
      const first = 'partage les courses du 12 novembre'
      expect((await say(f.assistant, `${first} avec Léa`)).title).toBe(
        'Avec qui ?',
      )
      expect((await say(f.assistant, first, 'Léa')).title).toBe('Avec qui ?')
      expect(await parts(f, first, 'Léa Petit')).toEqual([['Léa Petit', 750]])
      expect(
        await f.tx
          .select()
          .from(contactsTable)
          .where(eq(contactsTable.name, 'Léa')),
      ).toEqual([])
    })
  })
})
