import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import {
  accountsTable,
  categoriesTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import type { AssistantService } from '../assistant.service'
import { assistantSpec, NOW } from '../testing/with-assistant'

type Fixture = Parameters<Parameters<ReturnType<typeof assistantSpec>>[0]>[0]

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

const counted = async ({ tx }: Fixture) => {
  const { rows } = { rows: await tx.select().from(transactionsTable) }
  return [rows.length, (await tx.select().from(receivablesTable)).length]
}

/** Léa, who owes her part of two shops; Hugo, to whom nothing is owed. */
async function withPeople({ tx, contacts, owed }: Fixture) {
  const lea = await contacts.createContact({ name: 'Léa' })
  const hugo = await contacts.createContact({ name: 'Hugo' })
  const rows = await tx
    .select({ id: transactionsTable.id, day: transactionsTable.bookingDate })
    .from(transactionsTable)
    .orderBy(transactionsTable.bookingDate)
  const share = (at: number, amountCents: number) =>
    owed.createShares({
      transactionId: rows[at].id,
      shares: [{ contactId: lea.id, amountCents }],
    })
  return { lea, hugo, rows, share }
}

/** Money in of the day before, with that label. */
async function received(
  { tx, accountId }: Fixture,
  amountCents: number,
  rawLabel: string,
) {
  const [{ id }] = await tx
    .insert(transactionsTable)
    .values(
      await bankRows(tx, [
        {
          accountId,
          bookingDate: '2026-11-20',
          amountCents,
          rawLabel,
          kind: 'income' as const,
          dedupeHash: `assistant-in-${amountCents}`,
        },
      ]),
    )
    .returning({ id: transactionsTable.id })
  return id
}

describe.skipIf(!process.env.DATABASE_URL)('An operation, prepared', () => {
  const withData = assistantSpec()

  it('is ready at once when all is said, to the cent', async () => {
    await withData(async (f) => {
      const before = await counted(f)
      const reply = await say(f.assistant, 'note 35,07 € de courses hier')
      expect(reply.prepared).toMatchObject({
        kind: 'operation',
        name: 'Courses',
        label: null,
        categoryId: f.groceries,
        accountId: f.accountId,
        accountName: 'Compte Démo',
        amountCents: 3_507,
        date: '2026-11-20',
        isMoneyIn: false,
        shares: [],
      })
      // Nothing is written: the user saves it.
      expect(await counted(f)).toEqual(before)
    })
  })

  it('asks one thing at a time', async () => {
    await withData(async ({ assistant, groceries }) => {
      const said = ['ajoute une dépense', '8,40', 'courses', 'hier']
      expect((await say(assistant, said[0])).title).toBe('Combien ?')
      expect(await say(assistant, ...said.slice(0, 2))).toMatchObject({
        title: 'Dans quelle catégorie ?',
        followUps: ['Courses'],
        prepared: null,
      })
      expect(
        (await say(assistant, ...said.slice(0, 3))).prepared,
      ).toMatchObject({
        amountCents: 840,
        categoryId: groceries,
        date: '2026-11-21',
      })
      expect((await say(assistant, ...said)).prepared?.date).toBe('2026-11-20')
    })
  })

  it('files a shop where it was filed before', async () => {
    await withData(async ({ assistant, groceries }) => {
      const reply = await say(assistant, 'j’ai payé 12 € chez Superette Test')
      expect(reply.prepared).toMatchObject({
        label: 'Superette Test',
        categoryId: groceries,
      })
    })
  })

  it('is corrected by what is said next', async () => {
    await withData(async ({ tx, assistant }) => {
      const [{ id }] = await tx
        .insert(categoriesTable)
        .values({ slug: 'leisure', name: 'Loisirs', kind: 'expense' })
        .returning({ id: categoriesTable.id })
      const first = 'ajoute 35 € de courses'
      const then = async (next: string) =>
        (await say(assistant, first, next)).prepared
      expect(await then('plutôt 30,50 €')).toMatchObject({ amountCents: 3_050 })
      expect(await then('non, en loisirs')).toMatchObject({ categoryId: id })
      expect(await then('le 12 novembre')).toMatchObject({ date: '2026-11-12' })
      expect((await say(assistant, first, 'laisse tomber')).draft).toBeNull()
      expect(
        await say(assistant, first, 'combien j’ai dépensé en courses'),
      ).toMatchObject({ shape: 'figure', draft: null })
    })
  })

  it('asks for the day when it is not one', async () => {
    await withData(async ({ assistant }) => {
      expect(
        (await say(assistant, 'ajoute 35 € de courses la semaine dernière'))
          .title,
      ).toBe('Quel jour ?')
    })
  })

  it('is an income when it was received', async () => {
    await withData(async ({ tx, assistant }) => {
      const [{ id }] = await tx
        .insert(categoriesTable)
        .values({ slug: 'salary', name: 'Salaire', kind: 'income' })
        .returning({ id: categoriesTable.id })
      expect(
        (await say(assistant, 'j’ai reçu 1200 € de salaire')).prepared,
      ).toMatchObject({ isMoneyIn: true, categoryId: id, amountCents: 120_000 })
      expect(await say(assistant, 'j’ai reçu 50 €')).toMatchObject({
        title: 'Dans quelle catégorie ?',
        followUps: ['Salaire'],
      })
    })
  })

  it.each([
    ['ajoute 20 € de courses demain', 'Une opération se note une fois payée.'],
    ['Hugo a payé 40 € de courses pour moi', 'Ça se note dans Remboursements.'],
  ])('%s', async (question, title) => {
    await withData(async (f) => {
      await withPeople(f)
      expect(await say(f.assistant, question)).toMatchObject({
        title,
        prepared: null,
        draft: null,
      })
    })
  })

  it('only goes on an account that has operations', async () => {
    await withData(async ({ assistant, accounts }) => {
      await accounts.create({ name: 'Mon PEA', type: 'brokerage' })
      expect(
        (await say(assistant, 'ajoute 20 € de courses sur mon PEA')).prepared,
      ).toBeNull()
    })
  })

  it('is shared once said so', async () => {
    await withData(async (f) => {
      const { lea } = await withPeople(f)
      const first = await say(f.assistant, 'j’ai payé 31 € de courses avec Léa')
      expect(first.prepared?.shares).toEqual([])
      expect(first.followUps).toEqual(['Partager avec Léa'])
      const then = await say(
        f.assistant,
        'j’ai payé 31 € de courses avec Léa',
        'Partager avec Léa',
      )
      expect(then.prepared).toMatchObject({
        kind: 'operation',
        amountCents: 3_100,
        shares: [{ personId: lea.id, name: 'Léa', amountCents: 1_550 }],
        isUsualShare: false,
      })
    })
  })

  it('never takes a person for a shop, nor 30 % for 30 €', async () => {
    await withData(async (f) => {
      const { lea, rows } = await withPeople(f)
      await received(f, 1_500, 'VIR LEA')
      const first = 'j’ai payé 31 € de courses avec Léa'
      expect((await say(f.assistant, first)).prepared).toMatchObject({
        name: 'Courses',
        label: null,
      })
      expect(
        (await say(f.assistant, first, 'Partager avec Léa', '30 %')).prepared,
      ).toMatchObject({
        amountCents: 3_100,
        shares: [{ personId: lea.id, amountCents: 930 }],
      })
      expect(
        (await say(f.assistant, 'partage les courses avec Léa')).prepared
          ?.transactionId,
      ).toBe(rows[2].id)
    })
  })

  it('leaves who it is for out of its name', async () => {
    await withData(async (f) => {
      await withPeople(f)
      await f.tx
        .insert(categoriesTable)
        .values({ slug: 'transport', name: 'Transport', kind: 'expense' })
      const said = 'j’ai avancé 60 € de train pour Léa'
      expect((await say(f.assistant, said)).prepared).toMatchObject({
        name: 'Train',
        shares: [{ amountCents: 6_000 }],
      })
    })
  })

  it('says what its category shares by itself', async () => {
    await withData(async (f) => {
      const { lea } = await withPeople(f)
      await f.categoryShares.share(
        f.groceries,
        { parts: [{ contactId: lea.id, bps: 4_000 }] },
        NOW,
      )
      const question = 'ajoute 20 € de courses'
      expect((await say(f.assistant, question)).prepared).toMatchObject({
        shares: [{ name: 'Léa', amountCents: 800 }],
        isUsualShare: true,
      })
      await f.tx.execute(sql`
        update user_modules set enabled = false
        where module = 'shared-expenses'`)
      expect((await say(f.assistant, question)).prepared?.shares).toEqual([])
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('A sharing, prepared', () => {
  const withData = assistantSpec()

  it('finds the expense, and takes half of it', async () => {
    await withData(async (f) => {
      const { lea, rows } = await withPeople(f)
      const before = await counted(f)
      const reply = await say(
        f.assistant,
        'partage les courses du 5 novembre avec Léa',
      )
      expect(reply.prepared).toMatchObject({
        kind: 'share',
        transactionId: rows[1].id,
        amountCents: 4_250,
        date: '2026-11-05',
        shares: [{ personId: lea.id, amountCents: 2_125 }],
      })
      expect(await counted(f)).toEqual(before)
    })
  })

  it('asks which one, then with whom', async () => {
    await withData(async (f) => {
      const { hugo, rows } = await withPeople(f)
      const first = await say(f.assistant, 'partage une dépense')
      expect(first).toMatchObject({
        title: 'Quelle dépense ?',
        draft: { kind: 'share', asks: 'operation' },
      })
      expect(first.rows).toHaveLength(3)
      const pill = first.followUps[1]
      const second = await say(f.assistant, 'partage une dépense', pill)
      expect(second).toMatchObject({
        title: 'Avec qui ?',
        draft: { transactionId: rows[1].id, asks: 'person' },
      })
      const third = await say(f.assistant, 'partage une dépense', pill, 'Hugo')
      expect(third.prepared).toMatchObject({
        transactionId: rows[1].id,
        shares: [{ personId: hugo.id, amountCents: 2_125 }],
      })
    })
  })

  it('takes another one, another part, someone new', async () => {
    await withData(async (f) => {
      const { rows } = await withPeople(f)
      const first = 'partage les courses avec Léa'
      const found = await say(f.assistant, first)
      expect(found.prepared?.transactionId).toBe(rows[2].id)
      const other = await say(f.assistant, first, found.followUps[0])
      expect(other.prepared?.transactionId).toBe(rows[1].id)
      const part = async (next: string) =>
        (await say(f.assistant, first, next)).prepared?.shares[0].amountCents
      expect(await part('un tiers')).toBe(500)
      expect(await part('plutôt 3,20 € pour elle')).toBe(320)
      expect(await part('20 %')).toBe(300)
      expect((await say(f.assistant, first, '90 €')).title).toBe(
        'C’est plus que la dépense. Combien pour Léa ?',
      )
      const someone = await say(f.assistant, 'partage les courses', 'avec Zoé')
      expect(someone.prepared?.shares).toEqual([
        { personId: null, name: 'Zoé', amountCents: 750 },
      ])
    })
  })

  it('reads a part, or the whole', async () => {
    await withData(async (f) => {
      await withPeople(f)
      expect(
        (await say(f.assistant, 'Léa me doit 5 € pour les courses')).prepared,
      ).toMatchObject({ kind: 'share', shares: [{ amountCents: 500 }] })
      expect(
        (await say(f.assistant, 'partage 42,50 € de courses avec Léa'))
          .prepared,
      ).toMatchObject({ kind: 'share', date: '2026-11-05' })
      // The newest is 15 €: their part was of a dearer one.
      expect(
        (await say(f.assistant, 'Léa me doit 20 € pour les courses')).prepared,
      ).toMatchObject({ amountCents: 4_250, shares: [{ amountCents: 2_000 }] })
      // Not in Capi yet: added and shared at once.
      expect(
        (await say(f.assistant, 'j’ai avancé 40 € de courses pour Léa'))
          .prepared,
      ).toMatchObject({
        kind: 'operation',
        amountCents: 4_000,
        shares: [{ name: 'Léa', amountCents: 4_000 }],
      })
    })
  })

  it('leaves out what is shared already', async () => {
    await withData(async (f) => {
      const { rows, share } = await withPeople(f)
      await share(2, 500)
      expect(
        (await say(f.assistant, 'partage les courses avec Hugo')).prepared
          ?.transactionId,
      ).toBe(rows[1].id)
    })
  })

  it.each([
    ['je dois 20 € à Hugo', 'Ça se note dans Remboursements.'],
    [
      'partage toujours les courses avec Léa',
      'Un partage habituel se règle chez la personne.',
    ],
    [
      'partage les courses avec Léa et Hugo',
      'À plusieurs, ça se partage dans la dépense.',
    ],
  ])('%s', async (question, title) => {
    await withData(async (f) => {
      await withPeople(f)
      expect(await say(f.assistant, question)).toMatchObject({
        title,
        prepared: null,
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('A repayment, prepared', () => {
  const withData = assistantSpec()

  /** Léa owes 15 € of October, then 20 € of November. */
  async function withDebts(f: Fixture) {
    const { lea, hugo, rows, share } = await withPeople(f)
    await share(0, 1_500)
    await share(1, 2_000)
    const items = await f.tx
      .select({ id: receivablesTable.id, cents: receivablesTable.amountCents })
      .from(receivablesTable)
      .where(eq(receivablesTable.contactId, lea.id))
      .orderBy(receivablesTable.amountCents)
    return { lea, hugo, rows, items }
  }

  it('pays back the oldest first, without a transfer', async () => {
    await withData(async (f) => {
      const { lea, items } = await withDebts(f)
      const reply = await say(f.assistant, 'Léa m’a rendu 18,50 € en liquide')
      expect(reply.prepared).toMatchObject({
        kind: 'repayment',
        name: 'Léa',
        shares: [{ personId: lea.id }],
        isMoneyIn: true,
        transactionId: null,
        amountCents: 1_850,
        date: '2026-11-21',
        items: [
          { receivableId: items[0].id, amountCents: 1_500 },
          { receivableId: items[1].id, amountCents: 350 },
        ],
      })
    })
  })

  it('asks how much, then how', async () => {
    await withData(async (f) => {
      await withDebts(f)
      const first = 'Léa m’a remboursé'
      expect(await say(f.assistant, first)).toMatchObject({
        title: 'Combien ?',
        rows: [{ amountCents: 3_500 }],
        followUps: ['Tout'],
      })
      expect((await say(f.assistant, first, 'Tout')).title).toBe(
        'Par virement ?',
      )
      expect(
        (await say(f.assistant, first, 'Tout', 'Autrement')).prepared,
      ).toMatchObject({ amountCents: 3_500, transactionId: null })
      expect((await say(f.assistant, first, '50')).title).toBe(
        'C’est plus que ce qui reste dû. Combien ?',
      )
    })
  })

  it('links the transfer that says their name', async () => {
    await withData(async (f) => {
      const { items } = await withDebts(f)
      await received(f, 2_000, 'VIR INCONNU')
      const question = 'Léa m’a remboursé 20 €'
      expect((await say(f.assistant, question)).title).toBe('Par virement ?')
      const id = await received(f, 1_500, 'VIR LEA TEST')
      expect(
        (await say(f.assistant, 'Léa m’a remboursé 15 €')).prepared,
      ).toMatchObject({
        transactionId: id,
        date: '2026-11-20',
        items: [{ receivableId: items[0].id, amountCents: 1_500 }],
      })
    })
  })

  it('never notes a transfer that no statement has', async () => {
    await withData(async (f) => {
      await withDebts(f)
      expect(
        await say(f.assistant, 'Léa m’a remboursé 20 €', 'Par virement'),
      ).toMatchObject({
        title: 'Ce virement n’est pas encore dans vos relevés.',
        prepared: null,
        draft: null,
        link: { page: '/import' },
      })
    })
  })

  it('says when nothing is owed, and lets nothing go', async () => {
    await withData(async (f) => {
      const { lea } = await withDebts(f)
      expect((await say(f.assistant, 'j’ai remboursé 20 € à Hugo')).title).toBe(
        'Vous ne devez rien à Hugo.',
      )
      expect(await say(f.assistant, 'oublie ce que Léa me doit')).toMatchObject(
        { prepared: null, link: { page: `/owed/${lea.id}` } },
      )
    })
  })

  it('is saved as it was prepared', async () => {
    await withData(async (f) => {
      const { lea } = await withDebts(f)
      const { prepared } = await say(
        f.assistant,
        'Léa m’a tout rendu en liquide',
      )
      await f.owed.linkRepayment(
        { items: prepared!.items, paidOn: prepared!.date! },
        NOW,
      )
      expect((await f.contacts.getContact(lea.id)).owedToMeCents).toBe(0)
      expect(await f.tx.select().from(accountsTable)).toHaveLength(1)
    })
  })
})
