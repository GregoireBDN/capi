import '#/load-env'
import { describe, expect, it } from 'vitest'
import { categoriesTable, transactionsTable } from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** Savings, the month, the year, the statements, the investments (#1671). */
describe.skipIf(!process.env.DATABASE_URL)('looking back', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  /** A salary of 2 000 € in October. */
  async function paid({ tx, accountId }: Fixture) {
    const [{ id: categoryId }] = await tx
      .insert(categoriesTable)
      .values({ slug: 'salary', name: 'Salaire', kind: 'income' })
      .returning({ id: categoriesTable.id })
    await tx.insert(transactionsTable).values(
      await bankRows(tx, [
        {
          accountId,
          bookingDate: '2026-10-28',
          amountCents: 200_000,
          rawLabel: 'VIR SALAIRE TEST',
          kind: 'income' as const,
          categoryId,
          dedupeHash: 'assistant-salary',
        },
      ]),
    )
  }

  it('answers a month with the figures of its review', async () => {
    await withData(async (f) => {
      await paid(f)
      const { flow } = await f.dashboard.review('2026-10', { now: NOW })
      const reply = await asking(f)('le bilan du mois')
      expect(reply).toMatchObject({
        title: 'Octobre',
        amountCents: flow.netCents,
        caption: 'épargnés en octobre',
        gauge: { usedCents: 3_000, totalCents: 200_000 },
        rows: [{ kind: 'category', id: f.groceries, amountCents: 3_000 }],
        link: { page: '/month-review', period: '2026-10' },
        followUps: ['Et en septembre ?'],
      })
      expect(reply.amountCents).toBe(197_000)
      expect(await asking(f)('ce mois-ci c’était un bon mois')).toMatchObject({
        title: 'Novembre',
      })
      expect(await asking(f)('bilan de septembre')).toMatchObject({
        shape: 'text',
        title: 'Rien en septembre.',
        amountCents: null,
      })
    })
  })

  it('answers savings of a month, a year, a while, and on average', async () => {
    await withData(async (f) => {
      await paid(f)
      const ask = asking(f)
      const { totals } = await f.years.review(2026)
      const { averages } = await f.savings.overview(1, { now: NOW })
      expect(await ask('mon épargne du mois')).toMatchObject({
        amountCents: 5_750,
        caption: 'dépensés en trop en novembre',
        gauge: null,
        note: null,
        knownUntil: '2026-11-12',
      })
      expect(await ask('j’ai économisé combien cette année')).toMatchObject({
        amountCents: totals.savedCents,
        caption: 'épargnés en 2026',
        rows: [],
      })
      expect(await ask('mon épargne sur 2 mois')).toMatchObject({
        amountCents: totals.savedCents,
        caption: 'épargnés depuis le 1er octobre',
        link: null,
      })
      expect(await ask('combien je mets de côté par mois')).toMatchObject({
        amountCents: averages.find(({ months }) => months === 6)?.netCents,
        caption: 'épargnés le mois dernier',
      })
    })
  })

  it('never gives the savings of the month for an account or the reserves', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      await f.accounts.create({ name: 'Livret Test', type: 'savings' })
      for (const question of [
        'combien j’ai versé sur mon livret cette année',
        'mon matelas de sécurité',
      ])
        expect(await ask(question)).toMatchObject({
          shape: 'text',
          amountCents: null,
        })
    })
  })

  it('answers a year with the figures of its review', async () => {
    await withData(async (f) => {
      await paid(f)
      const { totals, categories } = await f.years.review(2026)
      expect(await asking(f)('mon année en résumé')).toMatchObject({
        title: 'Année 2026',
        amountCents: totals.savedCents,
        rows: [{ id: f.groceries, amountCents: categories[0].spentCents }],
        link: { page: '/year-review', period: '2026' },
        followUps: [],
      })
      expect(await asking(f)('fais le bilan de 2025')).toMatchObject({
        shape: 'text',
        title: 'Rien en 2025.',
      })
    })
  })

  it('says how far the statements go, and what a month misses', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      const account = { kind: 'account', id: f.accountId, date: '2026-11-12' }
      expect(await ask('mon dernier relevé date de quand')).toMatchObject({
        title: 'Relevés jusqu’au 12 novembre',
        rows: [account],
        link: { page: '/import' },
      })
      expect(await ask('est-ce que j’ai importé novembre')).toMatchObject({
        title: 'Novembre n’est pas complet.',
        rows: [account],
      })
      expect(await ask('est-ce que j’ai importé octobre')).toMatchObject({
        title: 'Octobre est complet.',
        rows: [],
      })
    })
  })

  it('answers investments with the figures of Patrimoine', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('mes placements')).toMatchObject({
        title: 'Pas encore de placement.',
      })
      const { id: pea } = await f.accounts.create({
        name: 'Bourse Test',
        type: 'brokerage',
      })
      const { id: life } = await f.accounts.create({
        name: 'Contrat Test',
        type: 'life_insurance',
      })
      const day = '2026-11-20'
      await f.investments.upsert(
        pea,
        day,
        {
          valueCents: 110_000,
          contributionsCents: 100_000,
        },
        NOW,
      )
      await f.investments.upsert(
        life,
        day,
        {
          valueCents: 48_000,
          contributionsCents: 50_000,
        },
        NOW,
      )
      const { totals } = await f.investments.summary(NOW)
      expect(await ask('mes placements')).toMatchObject({
        title: 'Placements',
        amountCents: totals.valueCents,
        rows: [{ id: pea }, { id: life }],
      })
      expect(await ask('combien j’ai gagné avec mes placements')).toMatchObject(
        {
          amountCents: totals.gainCents,
          caption: 'gagnés depuis le début',
        },
      )
      expect(await ask('combien vaut mon PEA')).toMatchObject({
        title: 'Bourse Test',
        thing: { kind: 'account', id: pea },
        amountCents: 110_000,
        caption: 'au 20 novembre',
      })
      expect(await ask('combien j’ai versé sur mon PEA')).toMatchObject({
        amountCents: 100_000,
        caption: 'investis',
      })
      expect(await ask('mon assurance vie a perdu combien')).toMatchObject({
        amountCents: 2_000,
        caption: 'perdus depuis le début',
      })
      expect(await ask('mon compte-titres')).toMatchObject({
        shape: 'text',
        title: 'Pas encore de « Comptes-titres ».',
        amountCents: null,
      })
    })
  })

  it('answers cryptos with the figures of Crypto, one coin or all', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('mes cryptos')).toMatchObject({
        title: 'Pas encore de crypto.',
      })
      const { id } = await f.accounts.create({
        name: 'Portefeuille Test',
        type: 'crypto',
      })
      await f.crypto.create(
        id,
        {
          assetId: 'bitcoin',
          symbol: 'BTC',
          name: 'Bitcoin',
          quantity: '0.5',
          investedCents: 2_000_000,
        },
        NOW,
      )
      await f.crypto.create(
        id,
        {
          assetId: 'ethereum',
          symbol: 'ETH',
          name: 'Ethereum',
          quantity: '2',
        },
        NOW,
      )
      await f.crypto.refreshAll(NOW)
      const { totals } = await f.crypto.portfolio(NOW)
      expect(await ask('mes cryptos')).toMatchObject({
        title: 'Crypto',
        amountCents: totals.valueCents,
        link: { page: '/crypto' },
      })
      expect(await ask('combien vaut mon bitcoin')).toMatchObject({
        title: 'Bitcoin',
        amountCents: 3_000_000,
      })
      expect(await ask('combien j’ai mis dans le bitcoin')).toMatchObject({
        amountCents: 2_000_000,
        caption: 'investis',
      })
      expect(await ask('le cours du bitcoin')).toMatchObject({
        amountCents: 6_000_000,
        caption: 'pour 1 BTC',
      })
      expect(await ask('solana ça vaut combien')).toMatchObject({
        shape: 'text',
        title: 'Pas de Solana dans vos cryptos.',
        amountCents: null,
      })
    })
  })
})
