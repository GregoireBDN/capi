import '#/load-env'
import { describe, expect, it } from 'vitest'
import { categoriesTable, transactionsTable } from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import type { AssistantReplyDto } from '../dto/reply.dto'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** What is asked of operations besides their sum (2026-12-29). */
describe.skipIf(!process.env.DATABASE_URL)('operations', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  /** Three visits to a shop, on two accounts: 40 €, 25 € and 10 €. */
  async function shopped({ tx, accounts, accountId, groceries }: Fixture) {
    const { id: card } = await accounts.create({
      name: 'Titres-restaurant',
      type: 'meal_voucher',
    })
    const row = (day: string, amountCents: number, on: string) => ({
      accountId: on,
      bookingDate: day,
      amountCents,
      rawLabel: 'CB BIOCOOP TEST',
      merchant: 'Biocoop Test',
      kind: 'expense' as const,
      categoryId: groceries,
      dedupeHash: `operations-${day}`,
    })
    await tx
      .insert(transactionsTable)
      .values(
        await bankRows(tx, [
          row('2026-09-10', -4_000, accountId),
          row('2026-10-10', -2_500, accountId),
          row('2026-11-10', -1_000, card),
        ]),
      )
    return card
  }

  async function asking(
    check: (
      ask: (
        question: string,
        previous?: AssistantReplyDto,
      ) => Promise<AssistantReplyDto>,
      f: Fixture & { card: string },
    ) => Promise<void>,
  ) {
    await withData(async (f) => {
      const card = await shopped(f)
      await check(
        (question, previous) =>
          f.assistant.ask(
            { question, previous: previous?.about ?? undefined },
            NOW,
          ),
        { ...f, card },
      )
    })
  }

  it('counts one account alone, called by its nickname', async () => {
    await asking(async (ask, { card, transactions }) => {
      const first = await ask('combien j’ai depenser avce ma carte resto')
      const { expenseCents } = await transactions.summary({
        accountId: card,
        kind: 'expense',
        from: '2026-11-01',
        to: '2026-11-30',
      })
      expect(first).toMatchObject({
        title: 'Titres-restaurant',
        thing: { kind: 'account', id: card },
        amountCents: 0 - expenseCents,
        link: { operations: { accountId: card } },
      })
      expect(first.amountCents).toBe(1_000)
      expect(await ask('Et sur 6 mois ?', first)).toMatchObject({
        title: 'Titres-restaurant',
        amountCents: 1_000,
        chart: { shape: 'bars' },
      })
    })
  })

  it('says how many times, on average, the biggest and the last', async () => {
    await asking(async (ask) => {
      const often = await ask('combien de fois je suis allé chez Biocoop')
      expect(often).toMatchObject({ words: '1 fois', amountCents: 1_000 })
      // November is not over: September and October are.
      expect(await ask('et par mois ?', often)).toMatchObject({
        words: '1 fois',
        amountCents: 3_250,
        caption: 'par mois, sur 2 mois',
      })
      expect(
        await ask('mon plus gros achat chez biocoop cette année'),
      ).toMatchObject({
        title: 'Biocoop Test',
        amountCents: 4_000,
        caption: 'le 10 septembre',
      })
      expect(
        await ask('quand est-ce que je suis allé chez Biocoop'),
      ).toMatchObject({
        words: 'Le 10 novembre',
        amountCents: 1_000,
        caption: 'cette fois-là, 3 fois en tout',
      })
    })
  })

  it('compares the same days, never a month not all there with a whole one', async () => {
    await asking(async (ask, { transactions }) => {
      const reply = await ask('j’ai dépensé plus que le mois dernier ?')
      const spent = async (from: string, to: string) =>
        0 - (await transactions.summary({ from, to })).expenseCents
      const change =
        (await spent('2026-11-01', '2026-11-12')) -
        (await spent('2026-10-01', '2026-10-12'))
      expect(reply).toMatchObject({
        amountCents: Math.abs(change),
        caption: 'de plus qu’en octobre',
        note: 'Aux mêmes dates, du 1er novembre au 12 novembre',
      })
    })
  })

  it('puts the shops in order, and gives a part in percent', async () => {
    await asking(async (ask) => {
      expect(await ask('dans quel magasin je dépense le plus')).toMatchObject({
        title: 'Biocoop Test',
        thing: { kind: 'shop', id: 'Biocoop Test' },
        amountCents: 7_500,
      })
      expect(
        await ask('quel pourcentage de mes dépenses part chez Biocoop'),
      ).toMatchObject({
        words: expect.stringMatching(/^15\s%$/) as string,
        gauge: { usedCents: 1_000, totalCents: 6_750 },
      })
    })
  })

  it('counts a shop the same way alone and among the others', async () => {
    await asking(async (ask, { tx, accountId, groceries }) => {
      const paid = (rawLabel: string, merchant: string | null) => ({
        accountId,
        bookingDate: '2026-10-08',
        amountCents: -15_000,
        rawLabel,
        merchant,
        kind: 'expense' as const,
        categoryId: groceries,
        dedupeHash: `operations-${rawLabel}`,
      })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          paid('PAIEMENT CB 0710 PARIS PICARD CARTE 4242', 'Picard'),
          // Its only word is read as a town: no merchant.
          paid('PAIEMENT CB 0710 PICARD CARTE 4242', null),
        ]),
      )
      const picard = { title: 'Picard', amountCents: 30_000 }
      expect(
        await ask('dans quel magasin je dépense le plus en octobre'),
      ).toMatchObject(picard)
      expect(await ask('combien chez Picard en octobre')).toMatchObject(picard)
    })
  })

  it('takes a tax or a rent for an expense, never for a purchase', async () => {
    await asking(async (ask, { tx, accountId }) => {
      const [{ id: taxes }] = await tx
        .insert(categoriesTable)
        .values({ slug: 'taxes', name: 'Impôts', kind: 'expense' })
        .returning({ id: categoriesTable.id })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          {
            accountId,
            bookingDate: '2026-11-08',
            amountCents: -90_000,
            rawLabel: 'PRLV IMPOTS TEST',
            kind: 'expense' as const,
            categoryId: taxes,
            dedupeHash: 'operations-tax',
          },
        ]),
      )
      expect(await ask('ma plus grosse dépense du mois')).toMatchObject({
        amountCents: 90_000,
      })
      expect(await ask('mon plus gros achat du mois')).toMatchObject({
        amountCents: 4_250,
      })
    })
  })

  it('adds up what is said together, and leaves out what is left out', async () => {
    await asking(async (ask, { tx, transactions, groceries, accountId }) => {
      const [{ id: rent }] = await tx
        .insert(categoriesTable)
        .values({ slug: 'rent', name: 'Loyer', kind: 'expense' })
        .returning({ id: categoriesTable.id })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          {
            accountId,
            bookingDate: '2026-11-03',
            amountCents: -70_000,
            rawLabel: 'VIR AGENCE TEST',
            kind: 'expense' as const,
            categoryId: rent,
            dedupeHash: 'operations-rent',
          },
        ]),
      )
      const spent = async (categoryId?: string) =>
        0 -
        (
          await transactions.summary({
            categoryId,
            kind: 'expense',
            from: '2026-11-01',
            to: '2026-11-30',
          })
        ).expenseCents

      const both = await ask('combien en courses et loyer en novembre')
      expect(both).toMatchObject({
        title: 'Courses et Loyer',
        amountCents: (await spent(groceries)) + (await spent(rent)),
        rows: [
          { id: groceries, amountCents: await spent(groceries) },
          { id: rent, amountCents: 70_000 },
        ],
        // Opérations shows one category or all of them, never a part.
        link: { operations: { month: '2026-11', categoryId: null } },
      })
      expect(await ask('et sans le loyer ?', both)).toMatchObject({
        title: 'Courses',
        amountCents: await spent(groceries),
      })

      const all = await ask('mes dépenses en novembre')
      expect(all.amountCents).toBe(await spent())
      const without = await ask('et sans le loyer ?', all)
      expect(without).toMatchObject({
        title: 'Dépenses sans Loyer',
        amountCents: (await spent()) - 70_000,
      })
      expect(without.rows.map(({ id }) => id)).not.toContain(rent)
      expect(
        await ask('ma plus grosse dépense de novembre sauf le loyer'),
      ).toMatchObject({ amountCents: 4_250 })
    })
  })

  it('keeps the amounts said', async () => {
    await asking(async (ask) => {
      expect(
        await ask('mes dépenses de plus de 30 € en novembre'),
      ).toMatchObject({
        amountCents: 4_250,
        caption: expect.stringContaining('plus de 30') as string,
        rows: [{ kind: 'operation', amountCents: -4_250 }],
      })
    })
  })

  it('says what it did not find, never the total of everything', async () => {
    await asking(async (ask) => {
      for (const question of [
        'combien j’ai dépensé chez Introuvable',
        'combien de fois je suis allé chez Introuvable',
        'mon plus gros achat chez Introuvable',
      ])
        expect(await ask(question)).toMatchObject({
          shape: 'text',
          title: expect.stringContaining('« Introuvable »') as string,
          amountCents: null,
        })
      expect(await ask('combien sur ma carte cadeau')).toMatchObject({
        title: 'Pas de compte « Cartes cadeaux ».',
      })
    })
  })
})
