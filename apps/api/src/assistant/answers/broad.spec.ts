import '#/load-env'
import { describe, expect, it } from 'vitest'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** « Des infos sur… », « comment vont mes finances » (#1809). */
describe.skipIf(!process.env.DATABASE_URL)('all there is on it', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  it('says a category’s month, the ones before, the last time, the year', async () => {
    await withData(async (f) => {
      const answer = await asking(f)('donne-moi des infos sur mes courses')
      expect(answer).toMatchObject({
        title: 'Courses',
        amountCents: 5_750,
        caption: 'dépensés en novembre',
        followUps: ['Et en octobre ?', 'Et sur 12 mois ?'],
      })
      expect(answer.chart?.months.slice(-2)).toMatchObject([
        { month: '2026-10', amountCents: 3_000 },
        { month: '2026-11', amountCents: 5_750 },
      ])
      expect(answer.rows).toMatchObject([
        {
          kind: 'fact',
          name: 'La dernière fois',
          amountCents: 1_500,
          detail: expect.stringMatching(/^12 novembre, /) as string,
        },
        // October alone is whole.
        { name: 'Par mois', amountCents: 3_000, detail: 'en moyenne' },
        { name: 'En 2026', amountCents: 8_750 },
      ])
    })
  })

  it('gives the figure alone when only a figure is asked', async () => {
    await withData(async (f) => {
      expect(await asking(f)('combien en courses')).toMatchObject({
        amountCents: 5_750,
        chart: null,
        rows: [{ kind: 'operation' }, { kind: 'operation' }],
      })
    })
  })

  it('goes back to the last month that has something, and says it', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      await f.tx.execute(
        `delete from transactions where booking_date >= '2026-11-05' and booking_date < '2026-11-12'` as never,
      )
      await f.tx.execute(
        `update transactions set category_id = null where booking_date >= '2026-11-01'` as never,
      )
      expect(await ask('mes courses')).toMatchObject({
        amountCents: 3_000,
        caption: 'dépensés en octobre, rien encore en novembre',
      })
      // The month said is the one answered.
      expect(await ask('mes courses en novembre')).toMatchObject({
        shape: 'text',
        title: 'Rien en novembre pour « Courses ».',
      })
      expect(await ask('des infos sur Zoumba')).toMatchObject({
        shape: 'text',
        title: 'Rien depuis le 1er novembre 2025 pour « Zoumba ».',
        read: { unknown: 'Zoumba' },
        followUps: [],
      })
    })
  })

  it('puts the other answers in a line each, as they are asked alone', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      const [all, money, spent, budget] = await Promise.all(
        [
          'comment vont mes finances',
          'mes comptes',
          'mes dépenses',
          'mon budget',
        ].map(ask),
      )
      expect(all).toMatchObject({
        about: { intent: 'overview' },
        title: money.title,
        amountCents: money.amountCents,
        followUps: ['Analyse mes finances'],
      })
      expect(all.rows.slice(0, 2)).toMatchObject([
        {
          kind: 'page',
          id: '/transactions',
          name: 'Dépensé',
          amountCents: spent.amountCents,
          detail: 'en novembre',
        },
        {
          id: '/budget',
          name: budget.title,
          amountCents: budget.amountCents,
          detail: 'restants',
        },
      ])
      expect(await ask('donne-moi des infos')).toMatchObject({
        about: { intent: 'overview' },
      })
    })
  })
})
