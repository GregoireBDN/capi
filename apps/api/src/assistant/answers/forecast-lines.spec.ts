import '#/load-env'
import { describe, expect, it } from 'vitest'
import { assistantSpec, NOW } from '../testing/with-assistant'
import { roughly } from './forecast-lines'

describe('roughly', () => {
  it.each([
    [690_238, 690_000],
    [-43_346, -45_000],
    [7_600, 8_000],
    [-740, -700],
    [20, 0],
    [0, 0],
  ])('says %i as %i', (cents, said) => {
    expect(roughly(cents)).toBe(said)
  })
})

/** The end of the month has no page (#1551): its answer says it all. */
describe.skipIf(!process.env.DATABASE_URL)('« fais-moi une prévision »', () => {
  const withData = assistantSpec()

  it('says the end of the month, and lines that add up to about it', async () => {
    await withData(async ({ assistant }) => {
      const answer = await assistant.ask(
        { question: 'fais-moi une prévision' },
        NOW,
      )
      expect(answer).toMatchObject({
        shape: 'figure',
        about: { intent: 'forecast' },
        title: 'Fin du mois',
        thing: { kind: 'forecast' },
        caption: 'environ, le 30 novembre',
        link: null,
      })
      expect(answer.rows.length).toBeGreaterThan(1)
      expect(answer.rows.every(({ kind }) => kind === 'forecast')).toBe(true)
      const sum = answer.rows.reduce((all, row) => all + row.amountCents!, 0)
      expect(Math.abs(sum - answer.amountCents!)).toBeLessThanOrEqual(5_000)
      expect(answer.rows.slice(1).every((row) => row.amountCents !== 0)).toBe(
        true,
      )
    })
  })

  it('keeps its line in « comment vont mes finances »', async () => {
    await withData(async ({ assistant }) => {
      const { rows } = await assistant.ask(
        { question: 'comment vont mes finances' },
        NOW,
      )
      expect(rows).toContainEqual(
        expect.objectContaining({ kind: 'fact', name: 'Fin du mois' }),
      )
    })
  })
})
