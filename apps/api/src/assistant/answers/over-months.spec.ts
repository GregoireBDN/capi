import '#/load-env'
import { describe, expect, it } from 'vitest'
import { assistantSpec, NOW } from '../testing/with-assistant'
import { drawnPeriod } from './over-months'

const TODAY = '2026-11-21'
const HALF_YEAR = { from: '2026-06-01', to: TODAY, unit: 'span' as const }

describe('drawnPeriod', () => {
  const drawn = (
    question: string,
    period: Parameters<typeof drawnPeriod>[2]['period'] = null,
  ) => drawnPeriod('spending', question, { period, today: TODAY })

  it('draws several months without being asked, one month never', () => {
    expect(drawn('mes courses sur 6 mois', HALF_YEAR)).toEqual(HALF_YEAR)
    const november = { from: '2026-11-01', to: '2026-11-30', unit: 'month' }
    expect(drawn('mes courses', november as never)).toBeNull()
    expect(drawn('mes courses')).toBeNull()
  })

  it('draws the six months that end there when a graph is asked', () => {
    expect(drawn('mes courses en graphe')).toEqual(HALF_YEAR)
    expect(
      drawn('la courbe de mes courses en septembre', {
        from: '2026-09-01',
        to: '2026-09-30',
        unit: 'month',
      }),
    ).toEqual({ from: '2026-04-01', to: '2026-09-30', unit: 'span' })
  })

  it('leaves out more months than a phone shows, and other requests', () => {
    const long = { ...HALF_YEAR, from: '2023-11-01' }
    expect(drawn('mes courses depuis 3 ans', long)).toBeNull()
    expect(
      drawnPeriod('budget', 'mon budget en graphe', {
        period: null,
        today: TODAY,
      }),
    ).toBeNull()
  })
})

describe.skipIf(!process.env.DATABASE_URL)('a figure over months', () => {
  const withData = assistantSpec()

  it('gives each month the figure Opérations has', async () => {
    await withData(async ({ assistant, transactions, groceries }) => {
      const reply = await assistant.ask(
        { question: 'mes courses sur 6 mois' },
        NOW,
      )
      const { expenseCents } = await transactions.summary({
        from: '2026-06-01',
        to: '2026-11-21',
        categoryId: groceries,
      })
      expect(reply).toMatchObject({
        title: 'Courses',
        amountCents: -expenseCents,
        rows: [],
        chart: { shape: 'bars' },
        followUps: ['Et sur 12 mois ?'],
      })
      expect(reply.chart?.months).toHaveLength(6)
      expect(reply.chart?.months.slice(-3)).toEqual([
        { month: '2026-09', amountCents: 0, partial: false },
        { month: '2026-10', amountCents: 3_000, partial: false },
        { month: '2026-11', amountCents: 5_750, partial: true },
      ])
    })
  })

  it('follows on over the same months, and back to one', async () => {
    await withData(async ({ assistant }) => {
      const first = await assistant.ask({ question: 'mes courses' }, NOW)
      expect(first).toMatchObject({ chart: null })
      const over = await assistant.ask(
        { question: 'Et sur 6 mois ?', previous: first.about! },
        NOW,
      )
      expect(over).toMatchObject({ title: 'Courses', amountCents: 8_750 })
      expect(over.chart?.months).toHaveLength(6)
      expect(
        await assistant.ask(
          { question: 'montre-moi ça en graphe', previous: first.about! },
          NOW,
        ),
      ).toMatchObject({ title: 'Courses', chart: { shape: 'bars' } })
      expect(
        await assistant.ask(
          { question: 'Et en octobre ?', previous: over.about! },
          NOW,
        ),
      ).toMatchObject({ amountCents: 3_000, chart: null })
    })
  })

  it('draws what is kept each month, the ones in the red below', async () => {
    await withData(async ({ assistant }) => {
      const reply = await assistant.ask(
        { question: 'mon épargne en graphe' },
        NOW,
      )
      expect(reply).toMatchObject({ title: 'Épargne', gauge: null })
      expect(reply.chart?.months.at(-1)).toEqual({
        month: '2026-11',
        amountCents: -5_750,
        partial: true,
      })
    })
  })

  it('draws the net worth of the dashboard, today for the last', async () => {
    await withData(async ({ assistant, dashboard }) => {
      const reply = await assistant.ask(
        { question: 'mon patrimoine en graphe' },
        NOW,
      )
      const { months } = await dashboard.history(6, { now: NOW })
      const known = months.filter(({ netWorthCents }) => netWorthCents !== null)
      expect(known.length).toBeGreaterThan(1)
      expect(reply.chart).toEqual({
        shape: 'curve',
        months: known.map(({ month, netWorthCents }) => ({
          month,
          amountCents: netWorthCents,
          partial: false,
        })),
      })
      expect(reply.amountCents).toBe(reply.chart?.months.at(-1)?.amountCents)
    })
  })
})
