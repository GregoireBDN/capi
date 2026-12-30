import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  captureCardsTable,
  importsTable,
  transactionsTable,
} from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { CaptureService } from './capture.service'
import { PHONE_ERRORS, PhoneCaptureService } from './phone-capture.service'

/**
 * The « Capi » shortcut's text and its cards (#1018), against the migrated
 * test database. Every test runs in a transaction that is rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-12T10:00:00Z')

interface Fixture {
  tx: Tx
  capture: CaptureService
  phone: PhoneCaptureService
  checking: string
  joint: string
}

describe.skipIf(!process.env.DATABASE_URL)(
  'PhoneCaptureService (database)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const [checking] = await tx
            .insert(accountsTable)
            .values({ name: 'Checking', type: 'checking' })
            .returning()
          // A savings account: the first checking one stays the default.
          const [joint] = await tx
            .insert(accountsTable)
            .values({ name: 'Joint', type: 'savings' })
            .returning()
          const database = { db: tx } as never
          const capture = new CaptureService(
            database,
            new CategorizationRulesService(database),
          )
          await fn({
            tx,
            capture,
            phone: new PhoneCaptureService(database, capture),
            checking: checking.id,
            joint: joint.id,
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    /** A note's line: an image may note none, a phrase always one. */
    function idOf(id: string | null): string {
      if (id === null) throw new Error('No line noted')
      return id
    }

    async function row(tx: Tx, id: string) {
      const [stored] = await tx
        .select()
        .from(transactionsTable)
        .where(eq(transactionsTable.id, id))
      return stored
    }

    it('notes a phrase said to Siri as one line « à confirmer », and says what it noted', async () => {
      await withFixture(async ({ tx, phone, checking }) => {
        const result = await phone.note(
          { text: '8,50 € café', source: 'dictation' },
          NOW,
        )
        expect(result.noted).toBe('8,50\u00a0€ · Café')
        expect(await row(tx, idOf(result.id))).toMatchObject({
          accountId: checking,
          amountCents: -850,
          rawLabel: 'Café',
          captureSource: 'dictation',
          captureCard: null,
          toConfirm: true,
          bookingDate: '2026-11-12',
        })
      })
    })

    it('notes two identical phrases twice: each call is a payment', async () => {
      await withFixture(async ({ phone }) => {
        const first = await phone.note(
          { text: 'café 2', source: 'dictation' },
          NOW,
        )
        const second = await phone.note(
          { text: 'café 2', source: 'dictation' },
          NOW,
        )
        expect(idOf(second.id)).not.toBe(idOf(first.id))
      })
    })

    it('keeps a foreign amount as said', async () => {
      await withFixture(async ({ tx, phone }) => {
        const result = await phone.note(
          { text: '$18.99\nDiner\nVisa test', source: 'apple_pay' },
          NOW,
        )
        expect(result.noted).toBe('18,99 USD · Diner')
        expect(await row(tx, idOf(result.id))).toMatchObject({
          amountCents: 0,
          capturedAmount: '-18.990',
          capturedCurrency: 'USD',
        })
      })
    })

    it.each([
      ['dictation', 'un café', PHONE_ERRORS.DICTATION],
      ['dictation', '8 €', PHONE_ERRORS.DICTATION],
      ['apple_pay', 'Boulangerie\n8 €', PHONE_ERRORS.APPLE_PAY],
      ['dictation', '0 € café', PHONE_ERRORS.AMOUNT],
    ] as const)(
      'refuses %s « %s » with a French message and writes nothing',
      async (source, text, message) => {
        await withFixture(async ({ tx, phone }) => {
          const error = await phone
            .note({ text, source }, NOW)
            .catch((e: unknown) => e)
          expect(error).toBeInstanceOf(BadRequestException)
          expect((error as BadRequestException).message).toBe(message)
          expect(
            await tx
              .select()
              .from(transactionsTable)
              .where(eq(transactionsTable.toConfirm, true)),
          ).toHaveLength(0)
        })
      },
    )

    it('asks for a new card, places it on the account chosen, and later payments land there', async () => {
      await withFixture(async ({ tx, capture, phone, checking, joint }) => {
        const first = await phone.note(
          { text: '12,40 €\nBoulangerie\nVisa Test', source: 'apple_pay' },
          NOW,
        )
        const second = await phone.note(
          { text: '3,10 €\nKiosque\nvisa  test', source: 'apple_pay' },
          NOW,
        )
        expect((await row(tx, idOf(first.id))).accountId).toBe(checking)
        let inbox = await capture.inbox()
        expect(inbox.lines.map((line) => line.newCard)).toEqual([true, true])

        await capture.confirm(idOf(first.id), { accountId: joint })
        expect(await row(tx, idOf(first.id))).toMatchObject({
          accountId: joint,
          toConfirm: false,
        })
        // The card's other waiting line followed it.
        expect((await row(tx, idOf(second.id))).accountId).toBe(joint)
        inbox = await capture.inbox()
        expect(inbox.lines).toMatchObject([
          { id: idOf(second.id), newCard: false },
        ])

        const third = await phone.note(
          { text: '5 €\nCafé\nVISA TEST', source: 'apple_pay' },
          NOW,
        )
        expect((await row(tx, idOf(third.id))).accountId).toBe(joint)
        expect((await phone.cards()).cards).toEqual([
          { id: expect.any(String), name: 'Visa Test', accountId: joint },
        ])
      })
    })

    it('moves a card and its waiting lines; forgetting it asks again', async () => {
      await withFixture(async ({ tx, capture, phone, checking, joint }) => {
        const first = await phone.note(
          { text: '4 €\nCafé\nCarte test', source: 'apple_pay' },
          NOW,
        )
        await capture.confirm(idOf(first.id), { accountId: joint })
        const waiting = await phone.note(
          { text: '6 €\nCafé\nCarte test', source: 'apple_pay' },
          NOW,
        )
        const [card] = (await phone.cards()).cards
        await phone.moveCard(card.id, checking)
        expect((await row(tx, idOf(waiting.id))).accountId).toBe(checking)
        // A line already confirmed stays where it was filed.
        expect((await row(tx, idOf(first.id))).accountId).toBe(joint)

        await phone.forgetCard(card.id)
        expect((await phone.cards()).cards).toEqual([])
        expect((await capture.inbox()).lines[0].newCard).toBe(true)
        await expect(phone.forgetCard(card.id)).rejects.toBeInstanceOf(
          NotFoundException,
        )
      })
    })

    it('remembers each way that noted a payment, once (#1781)', async () => {
      await withFixture(async ({ tx, phone }) => {
        expect((await phone.ways()).sources).toEqual([])
        await phone.note({ text: '8 € café', source: 'dictation' }, NOW)
        await phone.note({ text: '9 € thé', source: 'dictation' }, NOW)
        await phone.note(
          { text: '4 €\nCafé\nCarte test', source: 'apple_pay' },
          NOW,
        )
        // A text that gives no payment proves nothing.
        await expect(
          phone.note({ text: 'bonjour', source: 'screenshot' }, NOW),
        ).rejects.toBeInstanceOf(BadRequestException)
        expect((await phone.ways()).sources).toEqual(['apple_pay', 'dictation'])

        // The database refuses a second row for a way, and a way that is
        // not the phone's.
        await expect(
          tx.execute(
            sql`insert into capture_ways (source) values ('dictation')`,
          ),
        ).rejects.toMatchObject({
          cause: { constraint_name: 'capture_ways_user_id_source_unique' },
        })
      })
      await withFixture(async ({ tx }) => {
        await expect(
          tx.execute(sql`insert into capture_ways (source) values ('claude')`),
        ).rejects.toMatchObject({
          cause: { constraint_name: 'capture_ways_phone_source' },
        })
      })
    })

    it('moves a line without a card alone, and refuses an archived account', async () => {
      await withFixture(async ({ tx, capture, phone, joint }) => {
        const line = await phone.note(
          { text: '8 € café', source: 'dictation' },
          NOW,
        )
        await tx
          .update(accountsTable)
          .set({ archivedAt: NOW })
          .where(eq(accountsTable.id, joint))
        await expect(
          capture.confirm(idOf(line.id), { accountId: joint }),
        ).rejects.toBeInstanceOf(BadRequestException)
        expect((await row(tx, idOf(line.id))).toConfirm).toBe(true)
        expect(await tx.select().from(captureCardsTable)).toEqual([])
      })
    })

    it('refuses a card placed on another user’s account (database rule)', async () => {
      await withFixture(async ({ tx, checking }) => {
        const [other] = await asTableOwner(tx, () =>
          tx
            .insert(usersTable)
            .values({
              email: 'other-capture-card@capi.test',
              name: 'Other',
              ...acceptedTerms(),
            })
            .returning({ id: usersTable.id }),
        )
        await setOwner(tx, other.id)
        await expect(
          tx.transaction(async (nested) => {
            await nested.execute(
              sql`insert into capture_cards (name, account_id) values ('ut:v1:x', ${checking})`,
            )
          }),
        ).rejects.toMatchObject({
          cause: { constraint_name: 'capture_cards_account_id_owner_fk' },
        })
      })
    })

    /** A bank app screen as the phone reads it (synthetic). */
    const SCREEN = [
      'Solde',
      '1 234,56 €',
      "Aujourd'hui",
      'CAFE DE LA GARE',
      '-2,10 €',
      'CAFE DE LA GARE',
      '-2,10 €',
      'Mardi 10 novembre',
      'LIBRAIRIE EXEMPLE -12,90 €',
      'XQZ',
    ].join('\n')

    const lines = (tx: Tx) =>
      tx
        .select({
          day: transactionsTable.bookingDate,
          amountCents: transactionsTable.amountCents,
          label: transactionsTable.rawLabel,
          source: transactionsTable.captureSource,
          toConfirm: transactionsTable.toConfirm,
        })
        .from(transactionsTable)
        .orderBy(transactionsTable.bookingDate)

    it('notes every payment of a bank screen « à confirmer », identical ones too', async () => {
      await withFixture(async ({ tx, phone }) => {
        const result = await phone.note(
          { text: SCREEN, source: 'screenshot' },
          NOW,
        )
        expect(result).toMatchObject({
          noted: '3 paiements notés',
          skipped: 0,
          unreadable: [],
        })
        expect(await lines(tx)).toEqual([
          {
            day: '2026-11-10',
            amountCents: -1290,
            label: 'LIBRAIRIE EXEMPLE',
            source: 'screenshot',
            toConfirm: true,
          },
          {
            day: '2026-11-12',
            amountCents: -210,
            label: 'CAFE DE LA GARE',
            source: 'screenshot',
            toConfirm: true,
          },
          {
            day: '2026-11-12',
            amountCents: -210,
            label: 'CAFE DE LA GARE',
            source: 'screenshot',
            toConfirm: true,
          },
        ])
      })
    })

    it('adds nothing when the same screenshot is shared twice', async () => {
      await withFixture(async ({ tx, phone }) => {
        await phone.note({ text: SCREEN, source: 'screenshot' }, NOW)
        const again = await phone.note(
          { text: SCREEN, source: 'screenshot' },
          NOW,
        )
        expect(again).toEqual({
          id: null,
          noted: 'Déjà noté, rien de nouveau',
          skipped: 3,
          unreadable: [],
        })
        expect(await lines(tx)).toHaveLength(3)
      })
    })

    it('skips a payment already imported or captured by Apple Pay, not another one', async () => {
      await withFixture(async ({ tx, phone, checking }) => {
        // The statement's row, booked a day after the screen's day.
        const [statement] = await tx
          .insert(importsTable)
          .values({
            accountId: checking,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'f'.repeat(64),
          })
          .returning({ id: importsTable.id })
        await tx.insert(transactionsTable).values({
          importId: statement.id,
          accountId: checking,
          bookingDate: '2026-11-11',
          amountCents: -1290,
          rawLabel: 'PAIEMENT CB 1011 PARIS LIBRAIRIE EXEMPLE',
          kind: 'expense',
          dedupeHash: `test:${crypto.randomUUID()}`,
        })
        // One coffee already noted with Apple Pay.
        await phone.note(
          { text: '2,10 €\nCafé de la Gare\nCarte test', source: 'apple_pay' },
          NOW,
        )
        // Same amount and day, another café: a payment of its own.
        await phone.note(
          { text: '2,10 € café du coin', source: 'dictation' },
          NOW,
        )
        const result = await phone.note(
          { text: SCREEN, source: 'screenshot' },
          NOW,
        )
        expect(result).toMatchObject({
          noted: '1 paiement noté · 2 déjà notés',
          skipped: 2,
        })
        expect(
          (await lines(tx)).filter((line) => line.source === 'screenshot'),
        ).toHaveLength(1)
      })
    })

    it('gives a capture key the same answer for a payment already imported and a new one', async () => {
      await withFixture(async ({ tx, phone, checking }) => {
        const [statement] = await tx
          .insert(importsTable)
          .values({
            accountId: checking,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'e'.repeat(64),
          })
          .returning({ id: importsTable.id })
        await tx.insert(transactionsTable).values({
          importId: statement.id,
          accountId: checking,
          bookingDate: '2026-11-11',
          amountCents: -1290,
          rawLabel: 'PAIEMENT CB 1011 PARIS LIBRAIRIE EXEMPLE',
          kind: 'expense',
          dedupeHash: `test:${crypto.randomUUID()}`,
        })
        // Already in Capi (the statement's row) and new: same answer.
        const there = await phone.note(
          {
            text: 'Mardi 10 novembre\nLIBRAIRIE EXEMPLE -12,90 €',
            source: 'screenshot',
          },
          NOW,
          true,
        )
        const fresh = await phone.note(
          {
            text: 'Mardi 10 novembre\nLIBRAIRIE EXEMPLE -13,90 €',
            source: 'screenshot',
          },
          NOW,
          true,
        )
        expect(there).toEqual(fresh)
        expect(there).toEqual({
          id: null,
          noted: '1 paiement reçu',
          skipped: 0,
          unreadable: [],
        })
        // The duplicate check itself is unchanged: only the new one is written.
        expect(
          (await lines(tx)).filter((line) => line.source === 'screenshot'),
        ).toEqual([expect.objectContaining({ amountCents: -1390 })])
      })
    })

    it('notes a receipt photo as one line and lists what it could not read', async () => {
      await withFixture(async ({ tx, phone }) => {
        const result = await phone.note(
          {
            text: 'EPICERIE EXEMPLE\nPAIN 1,20\nTOTAL 1,20 €\nLe 11/11/2026',
            source: 'photo',
          },
          NOW,
        )
        expect(result.noted).toBe('1,20\u00a0€ · EPICERIE EXEMPLE')
        expect(await lines(tx)).toEqual([
          {
            day: '2026-11-11',
            amountCents: -120,
            label: 'EPICERIE EXEMPLE',
            source: 'photo',
            toConfirm: true,
          },
        ])
        await expect(
          phone.note(
            { text: 'FROMAGERIE\nCOMTE 8,40\nBRIE 5,10', source: 'photo' },
            NOW,
          ),
        ).rejects.toThrow(PHONE_ERRORS.IMAGE)
      })
    })

    it('says which lines it could not read', async () => {
      await withFixture(async ({ phone }) => {
        const result = await phone.note(
          {
            text: 'Hier\nPRESSING -7,00\n-3,00 €\n-4,00 €\nCORDONNERIE',
            source: 'screenshot',
          },
          NOW,
        )
        expect(result.unreadable).toEqual(['CORDONNERIE', '-3,00 €', '-4,00 €'])
        expect(result.noted).toBe(
          '7,00\u00a0€ · PRESSING · Illisible : «\u00a0CORDONNERIE\u00a0», «\u00a0-3,00 €\u00a0», «\u00a0-4,00 €\u00a0»',
        )
      })
    })

    it('refuses a phrase longer than a payment', async () => {
      await withFixture(async ({ phone }) => {
        await expect(
          phone.note(
            { text: `8 € ${'café '.repeat(120)}`, source: 'dictation' },
            NOW,
          ),
        ).rejects.toThrow(PHONE_ERRORS.TOO_LONG)
      })
    })
  },
)
