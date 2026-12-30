import '#/load-env'
import { describe, expect, it } from 'vitest'
import {
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** Today is 21 November 2026, a Saturday. */
const LAST_MONTH = '2026-10-02'

/** Yes, not yet, no, and the next time (#1714). */
describe.skipIf(!process.env.DATABASE_URL)('happened', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  /** A rent and a salary that come back every month, made up. */
  async function followed({ tx, accountId }: Fixture) {
    const [rent, salary] = await tx
      .insert(categoriesTable)
      .values([
        { slug: 'rent', name: 'Loyer', kind: 'expense' },
        { slug: 'salary', name: 'Salaire', kind: 'income' },
      ])
      .returning({ id: categoriesTable.id })
    const item = (
      name: string,
      way: { direction: 'debit' | 'credit'; categoryId: string },
      cents: number,
    ) => ({
      ...way,
      accountId,
      name,
      merchantKey: name.toUpperCase(),
      status: 'confirmed' as const,
      isFixedCost: way.direction === 'debit',
      cadence: 'monthly' as const,
      amountType: 'fixed' as const,
      typicalAmountCents: cents,
      latestAmountCents: cents,
      minAmountCents: cents,
      maxAmountCents: cents,
      confidence: 1,
      firstSeenDate: '2026-01-02',
      lastSeenDate: LAST_MONTH,
      occurrenceCount: 10,
    })
    const debit = { direction: 'debit' as const, categoryId: rent.id }
    const credit = { direction: 'credit' as const, categoryId: salary.id }
    const [rentItem] = await tx
      .insert(recurringItemsTable)
      .values([
        {
          ...item('Agence Test', debit, 80_000),
          nextExpectedDate: '2026-11-28',
        },
        {
          ...item('Employeur Test', credit, 200_000),
          nextExpectedDate: '2026-11-27',
        },
      ])
      .returning({ id: recurringItemsTable.id })
    await tx.insert(transactionsTable).values(
      await bankRows(tx, [
        {
          accountId,
          bookingDate: '2026-10-27',
          amountCents: 200_000,
          rawLabel: 'VIR EMPLOYEUR TEST',
          kind: 'income',
          categoryId: salary.id,
          dedupeHash: 'happened-salary',
        },
      ]),
    )
    return { rent: rent.id, rentItem: rentItem.id }
  }

  it('says yes and the day, or how many times', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      const twice = await ask('est-ce que j’ai fait des courses ce mois-ci')
      const { expenseCents } = await f.transactions.summary({
        categoryId: f.groceries,
        kind: 'expense',
        from: '2026-11-01',
        to: '2026-11-30',
      })
      expect(twice).toMatchObject({
        title: 'Courses',
        words: 'Oui, 2 fois',
        amountCents: 0 - expenseCents,
        caption: 'payés en novembre',
      })
      expect(twice.rows).toHaveLength(2)
      expect(
        await ask('est-ce que j’ai payé des courses en octobre'),
      ).toMatchObject({
        words: 'Oui, le 4 octobre',
        amountCents: 3_000,
        caption: 'payés',
      })
    })
  })

  it('says no, and the last time', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      await f.tx
        .insert(categoriesTable)
        .values({ slug: 'taxes', name: 'Impôts', kind: 'expense' })
      expect(
        await ask('est-ce que j’ai fait des courses cette semaine'),
      ).toMatchObject({
        words: 'Non',
        amountCents: 1_500,
        caption: 'la dernière fois, le 12 novembre',
        // Found nothing, and this may be why: said in the answer itself.
        note: 'Après le 12, il manque votre relevé',
        knownUntil: null,
      })
      expect(await ask('j’ai déjà payé les impôts ?')).toMatchObject({
        shape: 'text',
        title: 'Non, rien en novembre pour « Impôts ».',
      })
    })
  })

  it('says not yet, and the day it is expected', async () => {
    await withData(async (f) => {
      const { rent, rentItem } = await followed(f)
      const ask = asking(f)
      expect(await ask('mon loyer est passé ?')).toMatchObject({
        title: 'Loyer',
        words: 'Pas encore',
        amountCents: 80_000,
        caption: 'prévus le 28 novembre',
      })
      // What Capi wrote down for its day is on no statement: no yes.
      await f.tx.insert(transactionsTable).values(
        await bankRows(f.tx, [
          {
            accountId: f.accountId,
            bookingDate: '2026-11-20',
            amountCents: -80_000,
            rawLabel: 'Agence Test',
            kind: 'expense',
            manual: true,
            categoryId: rent,
            expectedRecurringItemId: rentItem,
            expectedOn: '2026-11-20',
            dedupeHash: 'happened-expected',
          },
        ]),
      )
      expect(await ask('mon loyer est passé ?')).toMatchObject({
        words: 'Pas encore vu',
        caption: 'prévus le 20 novembre',
      })
    })
  })

  it('says the next time of what comes back, else the last', async () => {
    await withData(async (f) => {
      await followed(f)
      const ask = asking(f)
      expect(
        await ask('quand est-ce que je touche mon salaire ?'),
      ).toMatchObject({
        title: 'Salaire',
        words: 'Le 27 novembre',
        amountCents: 200_000,
        caption: 'à recevoir',
        note: 'La dernière fois le 27 octobre',
      })
      expect(
        await ask('quand est-ce que j’ai touché mon salaire'),
      ).toMatchObject({ words: 'Le 27 octobre' })
      expect(await ask('quand est-ce que je fais les courses')).toMatchObject({
        words: 'Le 12 novembre',
      })
    })
  })

  it('says a weekday as a habit, and a day for one gone', async () => {
    await withData(async (f) => {
      const { rent } = await followed(f)
      await f.tx.insert(transactionsTable).values(
        await bankRows(f.tx, [
          {
            accountId: f.accountId,
            bookingDate: '2026-10-07',
            amountCents: -80_000,
            rawLabel: 'PRLV AGENCE TEST',
            kind: 'expense',
            categoryId: rent,
            dedupeHash: 'happened-rent',
          },
          {
            accountId: f.accountId,
            bookingDate: '2026-10-10',
            amountCents: -2_100,
            rawLabel: 'CB MARCHE FACTICE',
            kind: 'expense',
            categoryId: f.groceries,
            dedupeHash: 'happened-saturday',
          },
        ]),
      )
      const ask = asking(f)
      // The three whole weeks of October: a Saturday, and the rent.
      expect(await ask('quel jour je dépense le plus ?')).toMatchObject({
        words: 'Le samedi',
        amountCents: 700,
        caption: 'en moyenne, sur 3 semaines',
        note: 'Sans le loyer ni les factures',
      })
      expect(
        await ask('quel jour j’ai le plus dépensé en novembre'),
      ).toMatchObject({
        words: 'Le 5 novembre',
        amountCents: 4_250,
        caption: 'ce jour-là',
      })
    })
  })

  it('says whether a budget or an account holds', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(
        await ask('est-ce que j’ai dépassé mon budget courses ?'),
      ).toMatchObject({ words: 'Non', amountCents: 4_250 })
      expect(await ask('je tiens mon budget ?')).toMatchObject({ words: 'Oui' })
      expect(await ask('je suis à découvert ?')).toMatchObject({
        title: 'Compte Démo',
      })
    })
  })
})
