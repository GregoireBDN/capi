import '#/load-env'
import { describe, expect, it } from 'vitest'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** The end of the month has no page (#1551): its answer says it all. */
describe.skipIf(!process.env.DATABASE_URL)('« fais-moi une prévision »', () => {
  const withData = assistantSpec()

  it('says the end of the month, and lines that add up to it', async () => {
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
        caption: 'prévus le 30 novembre',
        link: null,
      })
      expect(answer.rows.length).toBeGreaterThan(1)
      expect(answer.rows.every(({ kind }) => kind === 'fact')).toBe(true)
      expect(
        answer.rows.reduce((sum, row) => sum + (row.amountCents ?? 0), 0),
      ).toBe(answer.amountCents)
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
