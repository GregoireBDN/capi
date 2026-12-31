import '#/load-env'
import { describe, expect, it } from 'vitest'
import { categoriesTable, transactionsTable } from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** « Combien on m’a remboursé »: a criterion, never a category (#1834). */
describe.skipIf(!process.env.DATABASE_URL)('refunds asked', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  /** Two refunds filed with what they pay back, and a salary. */
  async function refunded({ tx, accountId, groceries }: Fixture) {
    const [health, salary] = await tx
      .insert(categoriesTable)
      .values([
        { slug: 'health', name: 'Santé', kind: 'expense' },
        { slug: 'salary', name: 'Salaire', kind: 'income' },
      ])
      .returning()
    const row = (
      bookingDate: string,
      amountCents: number,
      filed: { categoryId: string; kind: 'expense' | 'income' },
      rawLabel: string,
    ) => ({
      accountId,
      bookingDate,
      amountCents,
      rawLabel,
      merchant: rawLabel,
      dedupeHash: `refunds-${bookingDate}-${amountCents}`,
      ...filed,
    })
    const inHealth = { categoryId: health.id, kind: 'expense' } as const
    await tx
      .insert(transactionsTable)
      .values(
        await bankRows(tx, [
          row('2026-11-03', -6_000, inHealth, 'Cabinet Test'),
          row('2026-11-10', 4_000, inHealth, 'CPAM Test'),
          row('2026-10-12', 700, inHealth, 'CPAM Test'),
          row(
            '2026-11-06',
            1_500,
            { categoryId: groceries, kind: 'expense' },
            'Superette Test',
          ),
          row(
            '2026-11-02',
            200_000,
            { categoryId: salary.id, kind: 'income' },
            'Employeur Test',
          ),
        ]),
      )
    return health.id
  }

  it('adds up what was paid back, never the salary', async () => {
    await withData(async (f) => {
      const health = await refunded(f)
      const first = await f.assistant.ask(
        { question: 'combien on m’a remboursé ce mois-ci ?' },
        NOW,
      )
      expect(first).toMatchObject({
        shape: 'figure',
        title: 'Remboursements',
        amountCents: 5_500,
        link: { operations: { month: '2026-11', refund: true } },
      })
      expect(first.caption).toContain('remboursés')
      expect(first.rows).toMatchObject([
        { kind: 'category', id: health, amountCents: 4_000 },
        { kind: 'category', id: f.groceries, amountCents: 1_500 },
      ])
      // The next question goes on from it.
      expect(
        await f.assistant.ask(
          { question: 'et en octobre ?', previous: first.about ?? undefined },
          NOW,
        ),
      ).toMatchObject({ title: 'Remboursements', amountCents: 700 })
    })
  })

  it('says whether someone paid back, and when', async () => {
    await withData(async (f) => {
      await refunded(f)
      const reply = await f.assistant.ask(
        { question: 'la sécu m’a remboursé ?' },
        NOW,
      )
      expect(reply).toMatchObject({
        words: 'Oui, le 10 novembre',
        amountCents: 4_000,
      })
    })
  })
})
