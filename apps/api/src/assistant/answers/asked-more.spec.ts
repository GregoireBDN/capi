import '#/load-env'
import { describe, expect, it } from 'vitest'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** What is asked of the rest besides its figure (2026-12-29). */
describe.skipIf(!process.env.DATABASE_URL)('asked more', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  /** Two made-up subscriptions, one of them dearer than before. */
  async function subscribed({ tx, accountId }: Fixture) {
    await tx.insert(recurringItemsTable).values(
      ['Musique Test', 'Films Test'].map((name, at) => ({
        accountId,
        merchantKey: name.toUpperCase(),
        direction: 'debit' as const,
        name,
        status: 'confirmed' as const,
        isFixedCost: true,
        isSubscription: true,
        cadence: 'monthly' as const,
        amountType: 'fixed' as const,
        typicalAmountCents: 1_000 + at * 500,
        latestAmountCents: 1_000 + at * 500,
        minAmountCents: 1_000,
        maxAmountCents: 1_000 + at * 500,
        confidence: 1,
        firstSeenDate: `2026-0${at + 1}-15`,
        lastSeenDate: '2026-11-15',
        nextExpectedDate: `2026-12-1${5 - at}`,
        occurrenceCount: 9,
      })),
    )
  }

  it('answers subscriptions: how many, a year, the dearest, the next', async () => {
    await withData(async (f) => {
      await subscribed(f)
      const ask = asking(f)
      expect(await ask('combien d’abonnements j’ai')).toMatchObject({
        words: '2 abonnements',
        amountCents: 2_500,
        caption: 'par mois',
      })
      expect(
        await ask('combien me coûtent mes abonnements par an'),
      ).toMatchObject({ amountCents: 30_000, caption: 'par an' })
      expect(await ask('mon abonnement le plus cher')).toMatchObject({
        title: 'Films Test',
        amountCents: 1_500,
      })
      expect(await ask('quand est prélevé Films Test')).toMatchObject({
        title: 'Films Test',
        words: 'Le 14 décembre',
        amountCents: 1_500,
      })
    })
  })

  it('names the budgets exceeded, and what is left a day', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('j’ai dépassé mon budget ?')).toMatchObject({
        shape: 'text',
        title: 'Aucun budget dépassé en novembre.',
      })
      // 42,50 € left, 21 to 30 November: ten days.
      expect(
        await ask('je peux dépenser combien par jour jusqu’à la fin du mois'),
      ).toMatchObject({
        amountCents: 425,
        caption: 'par jour jusqu’au 30 novembre',
      })
    })
  })

  it('says what is left once a purchase is paid', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      const { amountCents } = await ask(
        'combien il me restera à la fin du mois',
      )
      expect(
        await ask('est-ce que je peux me permettre 150 euros de chaussures'),
      ).toMatchObject({
        title: 'Ça ne passe pas',
        amountCents: amountCents! - 15_000,
      })
    })
  })

  it('gives a past balance, the fullest account, how many there are', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      const { id } = await f.accounts.create({
        name: 'Livret Démo',
        type: 'savings',
      })
      await f.tx.insert(transactionsTable).values(
        await bankRows(f.tx, [
          {
            accountId: id,
            bookingDate: '2026-10-02',
            amountCents: 50_000,
            rawLabel: 'VERSEMENT TEST',
            kind: 'transfer' as const,
            dedupeHash: 'asked-more-paid',
          },
        ]),
      )
      const then = await f.accounts.list({ asOf: '2026-10-31' })
      expect(
        await ask('combien j’avais sur mon compte démo fin octobre'),
      ).toMatchObject({
        title: 'Compte Démo',
        amountCents: then.find(({ id: one }) => one === f.accountId)!
          .balanceCents,
        caption: 'le 31 octobre',
      })
      expect(await ask('quel compte a le plus d’argent')).toMatchObject({
        title: 'Livret Démo',
        thing: { kind: 'account', id },
      })
      expect(await ask('combien de comptes j’ai')).toMatchObject({
        words: '2 comptes',
      })
      expect(
        await ask('combien j’ai versé sur mon livret cette année'),
      ).toMatchObject({ amountCents: 50_000, caption: 'versés en 2026' })
    })
  })

  it('says it knows nobody of that name', async () => {
    await withData(async (f) => {
      expect(await asking(f)('combien je dois à Zoé')).toMatchObject({
        shape: 'text',
        title: 'Personne ne s’appelle « Zoé ».',
      })
    })
  })
})
