import '#/load-env'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { randomBytes, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withTextKeys } from '#/common/encryption/user-text'
import {
  assistantWordsTable,
  categoriesTable,
  contactsTable,
  envelopesTable,
  transactionsTable,
} from '#/database/schema'
import { assistantSpec, NOW } from './testing/with-assistant'

/** Made-up shops: « Superette » and « Marche Factice » (`with-assistant`). */
const SHOP = 'Superette'
const ASK = 'combien j’ai mis dans la baraque ce mois-ci'

describe.skipIf(!process.env.DATABASE_URL)('OwnWordsService', () => {
  const spec = assistantSpec()
  type Told = Parameters<Parameters<typeof spec>[0]>[0]

  /** The same data, its shops told apart from their labels. */
  const withData = (fn: (f: Told) => Promise<void>) =>
    spec(async (f) => {
      await f.tx.execute(sql`update transactions set merchant =
        case when raw_label like '%SUPERETTE%' then ${SHOP}
          else 'Marche Factice' end`)
      await fn(f)
    })

  it('is understood from the next conversation on, until it is forgotten', async () => {
    await withData(async ({ assistant, words }) => {
      const before = await assistant.ask({ question: ASK }, NOW)
      expect(before).toMatchObject({
        shape: 'text',
        read: { unknown: 'la baraque' },
      })

      const learnt = await words.learn({
        word: 'la baraque',
        kind: 'shop',
        id: SHOP,
      })
      expect(learnt).toMatchObject({ word: 'la baraque', name: SHOP })
      const known = await assistant.ask({ question: ASK }, NOW)
      expect(known).toMatchObject({
        title: SHOP,
        amountCents: 4_250,
        read: { unknown: null, unused: [] },
      })
      // Without its small word, and with another one.
      for (const question of ['ma baraque en novembre', 'et baraque ?'])
        expect(await assistant.ask({ question }, NOW)).toMatchObject({
          title: SHOP,
        })

      await words.forget(learnt.id)
      expect(await words.list()).toEqual([])
      expect(await assistant.ask({ question: ASK }, NOW)).toMatchObject({
        read: { unknown: 'la baraque' },
      })
    })
  })

  it('names one thing: said again, the last meaning is kept', async () => {
    await withData(async ({ words, accountId, groceries }) => {
      await words.learn({ word: 'la baraque', kind: 'shop', id: SHOP })
      await words.learn({ word: 'Ma Baraque', kind: 'account', id: accountId })
      expect(await words.list()).toMatchObject([
        { word: 'Ma Baraque', kind: 'account', thing: accountId },
      ])
      await words.learn({ word: 'baraque', kind: 'category', id: groceries })
      expect(await words.list()).toMatchObject([
        { word: 'baraque', kind: 'category', name: 'Courses' },
      ])
    })
  })

  it('names a person and an envelope too', async () => {
    await withData(async ({ tx, words, assistant }) => {
      const [person] = await tx
        .insert(contactsTable)
        .values({ name: 'Camille' })
        .returning({ id: contactsTable.id })
      const [envelope] = await tx
        .insert(envelopesTable)
        .values({ name: 'Imprévus' })
        .returning({ id: envelopesTable.id })
      await words.learn({ word: 'mamie', kind: 'person', id: person.id })
      await words.learn({
        word: 'le bas de laine',
        kind: 'envelope',
        id: envelope.id,
      })
      expect((await words.list()).map(({ name }) => name)).toEqual([
        'Imprévus',
        'Camille',
      ])
      const { about } = await assistant.ask(
        { question: 'combien me doit mamie' },
        NOW,
      )
      expect(about).toMatchObject({ intent: 'owed', personId: person.id })
    })
  })

  it('waits while what it names is archived, and goes with it', async () => {
    await withData(async ({ tx, words, assistant, groceries }) => {
      await words.learn({ word: 'la bouffe', kind: 'category', id: groceries })
      const isGroceries = eq(categoriesTable.id, groceries)
      const archive = (archivedAt: Date | null) =>
        tx.update(categoriesTable).set({ archivedAt }).where(isGroceries)
      const question = 'combien pour la bouffe en novembre'

      await archive(NOW)
      expect(await words.list()).toMatchObject([{ archived: true }])
      const { read } = await assistant.ask({ question }, NOW)
      expect(read?.unknown).toBe('la bouffe')

      await archive(null)
      expect(await assistant.ask({ question }, NOW)).toMatchObject({
        title: 'Courses',
      })
    })
  })

  it('refuses a word every question says, and what the user does not have', async () => {
    await withData(async ({ words, groceries }) => {
      for (const word of ['la', 'combien', 'mon argent'])
        await expect(
          words.learn({ word, kind: 'category', id: groceries }),
        ).rejects.toBeInstanceOf(BadRequestException)
      for (const kind of ['account', 'category', 'person', 'envelope'] as const)
        await expect(
          words.learn({ word: 'la baraque', kind, id: randomUUID() }),
        ).rejects.toBeInstanceOf(BadRequestException)
      await expect(
        words.learn({ word: 'la baraque', kind: 'shop', id: 'Ailleurs' }),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(words.forget(randomUUID())).rejects.toBeInstanceOf(
        NotFoundException,
      )
      expect(await words.list()).toEqual([])
    })
  })

  it('offers the shops paid, never who paid the user', async () => {
    await withData(async ({ tx, words, accountId }) => {
      await tx.insert(transactionsTable).values(
        (['income', 'expense'] as const).map((kind) => ({
          accountId,
          bookingDate: '2026-11-18',
          amountCents: kind === 'income' ? 150_000 : -900,
          rawLabel: 'NOTE A LA MAIN',
          // What is left of a label is no shop either.
          merchant: kind === 'income' ? 'Employeur Factice' : '42',
          kind,
          manual: true,
          dedupeHash: `manual:${randomUUID()}`,
        })),
      )
      expect(await words.shops()).toEqual(['Marche Factice', SHOP])
    })
  })

  it('keeps the word and the shop under the user’s key, and nothing of the question', async () => {
    await withData(async ({ tx, words, assistant }) => {
      const [{ id: userId }] = await tx.execute<{ id: string }>(
        sql`select app_user_id() as id`,
      )
      const keys = { userId, textKey: randomBytes(32), encrypted: true }
      await withTextKeys(keys, async () => {
        await words.learn({ word: 'La Baraque', kind: 'shop', id: SHOP })
        const raw = await tx.execute(sql`select * from assistant_words`)
        expect(raw).toHaveLength(1)
        expect(raw[0]).toMatchObject({
          word: expect.stringMatching(/^ut:v1:/) as string,
          shop: expect.stringMatching(/^ut:v1:/) as string,
          word_index: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
        })
        expect(JSON.stringify(raw)).not.toMatch(/baraque|superette/i)

        // Asked, then said again: still one row, and still read.
        await assistant.ask({ question: ASK }, NOW)
        await words.learn({ word: 'la baraque', kind: 'shop', id: SHOP })
        expect(await words.list()).toMatchObject([
          { word: 'la baraque', name: SHOP },
        ])
        const [{ rows }] = await tx
          .select({ rows: sql<number>`count(*)::int` })
          .from(assistantWordsTable)
        expect(rows).toBe(1)
      })
    })
  })
})
