import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  activeKeyring,
  decryptField,
  parseKeyring,
} from '#/common/encryption/field-encryption'
import { walletKeyHash } from '#/crypto/wallet-keys/wallet-keys.repository'
import { sweepIn } from './encryption-sweep'
import * as schema from './schema'
import { ENCRYPTED_COLUMNS } from './schema/encrypted'

const ROLLBACK = Symbol('rollback')
const XPUB =
  'xpub6BosfCnifzxcFwrSzQiqu2DBVTshkCXacvNsWGYJVVhhawA7d4R5WSWGFNbi8Aw6ZRc1brxMyWMzG3DSSSSoekkudhUd9yLb6qx39T9nMdj'

/**
 * Encryption at rest (#569): what Postgres holds, what the app reads, and a
 * key rotation. Each case runs in a transaction rolled back at the end.
 */
describe.skipIf(!process.env.DATABASE_URL)('encrypted columns (#569)', () => {
  let client: postgres.Sql

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  })
  afterAll(async () => {
    await client.end()
  })

  async function rolledBack(
    fn: (
      tx: postgres.TransactionSql,
      db: ReturnType<typeof drizzle<typeof schema>>,
    ) => Promise<void>,
  ) {
    await client
      .begin(async (tx) => {
        // Drizzle over the same transaction: it reads the client's parsers.
        const db = drizzle(
          Object.assign(tx, {
            options: client.options,
          }) as unknown as postgres.Sql,
          { schema },
        )
        const [user] = await tx<{ id: string }[]>`
          insert into users (email, name, terms_accepted_at, terms_version)
          values ('chiffre@capi.test', 'Spec', now(), current_date)
          returning id`
        await tx`select set_config('app.user_id', ${user.id}, true)`
        await fn(tx, db)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function seed(db: ReturnType<typeof drizzle<typeof schema>>) {
    const [account] = await db
      .insert(schema.accountsTable)
      .values({ name: 'Ledger', type: 'crypto', cryptoSource: 'wallet' })
      .returning()
    await db.insert(schema.cryptoWalletKeysTable).values({
      accountId: account.id,
      family: 'bitcoin',
      publicKey: XPUB,
      publicKeyHash: walletKeyHash(XPUB),
      chains: ['bitcoin'],
    })
    await db
      .insert(schema.contactsTable)
      .values({ name: 'Camille', matchLabels: ['CAMILLE MARTIN'] })
    await db
      .insert(schema.monthClosesTable)
      .values({ month: '2026-10', notes: 'Remboursement à suivre' })
    return account
  }

  it('lists every encrypted column once', () => {
    const names = ENCRYPTED_COLUMNS.map((c) => `${c.table}.${c.column}`)
    expect(new Set(names).size).toBe(names.length)
    expect(names).toEqual(
      expect.arrayContaining([
        'crypto_wallet_keys.public_key',
        'contacts.match_labels',
        'transactions.note',
        'web_push_keys.private_key',
      ]),
    )
  })

  it('stores ciphertext only, and the app reads clear text', async () => {
    await rolledBack(async (tx, db) => {
      await seed(db)
      const dump = await tx<{ v: string }[]>`
        select public_key as v from crypto_wallet_keys
        union all select match_labels from contacts
        union all select notes from month_closes`
      expect(dump).toHaveLength(3)
      for (const { v } of dump) {
        expect(v).toMatch(/^enc:v1:dev:/)
        expect(v).not.toMatch(/xpub|CAMILLE|Remboursement/)
      }
      const [key] = await db.select().from(schema.cryptoWalletKeysTable)
      expect(key.publicKey).toBe(XPUB)
      const [contact] = await db.select().from(schema.contactsTable)
      expect(contact.matchLabels).toEqual(['CAMILLE MARTIN'])
      const [close] = await db
        .select({ notes: schema.monthClosesTable.notes })
        .from(schema.monthClosesTable)
      expect(close.notes).toBe('Remboursement à suivre')
    })
  })

  it('refuses clear text in an encrypted column', async () => {
    await rolledBack(async (tx) => {
      await expect(
        tx.savepoint(
          (sp) =>
            sp`insert into month_closes (month, notes) values ('2026-09', 'en clair')`,
        ),
      ).rejects.toThrow(/month_closes_notes_encrypted/)
    })
  })

  it('keeps a wallet key unique per user through its hash', async () => {
    await rolledBack(async (tx, db) => {
      const account = await seed(db)
      await expect(
        tx.savepoint(async () => {
          await db.insert(schema.cryptoWalletKeysTable).values({
            accountId: account.id,
            family: 'bitcoin',
            publicKey: XPUB,
            publicKeyHash: walletKeyHash(XPUB),
            chains: ['bitcoin'],
          })
        }),
      ).rejects.toMatchObject({
        cause: { constraint_name: 'crypto_wallet_keys_public_key_unique' },
      })
    })
  })

  it('re-encrypts every value under a new key (rotation)', async () => {
    await rolledBack(async (tx, db) => {
      await seed(db)
      const next = parseKeyring(
        `k2:${randomBytes(32).toString('base64')},dev:${activeKeyring().current.key.toString('base64')}`,
      )
      expect(
        await sweepIn(tx, next, { validate: false }),
      ).toBeGreaterThanOrEqual(3)
      const [key] = await tx<{ public_key: string; public_key_hash: string }[]>`
        select public_key, public_key_hash from crypto_wallet_keys`
      expect(key.public_key).toMatch(/^enc:v1:k2:/)
      expect(
        decryptField('crypto_wallet_keys.public_key', key.public_key, next),
      ).toBe(XPUB)
      expect(key.public_key_hash).not.toBe(walletKeyHash(XPUB))
      const [close] = await tx<{ notes: string }[]>`
        select notes from month_closes where month = '2026-10'`
      expect(decryptField('month_closes.notes', close.notes, next)).toBe(
        'Remboursement à suivre',
      )
      // Nothing left under the old key: a second pass finds nothing.
      expect(await sweepIn(tx, next, { validate: false })).toBe(0)
      const left = await db
        .select({ id: schema.monthClosesTable.id })
        .from(schema.monthClosesTable)
        .where(eq(schema.monthClosesTable.month, '2026-10'))
      expect(left).toHaveLength(1)
    })
  })
})
