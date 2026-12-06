import '#/load-env'
import { randomBytes } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import {
  type TextKeys,
  TextLockedError,
  withTextKeys,
} from '#/common/encryption/user-text'
import * as schema from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'

/**
 * The last copies of labels and names under the user's key (#839): the
 * database rules of migration 0097, and a `jsonb` column under the key
 * (`userJson`) read and written through Drizzle. Synthetic rows only; each
 * test runs in a rolled-back transaction.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const UT = 'ut:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const HEX = 'a'.repeat(64)

describe.skipIf(!process.env.DATABASE_URL)('remaining user text (#839)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(
    fn: (tx: Tx, owner: { id: string; accountId: string }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        const id = await asSpecOwner(tx)
        const [account] = await tx
          .insert(schema.accountsTable)
          .values({ name: 'Compte test', type: 'checking' })
          .returning({ id: schema.accountsTable.id })
        await fn(tx, { id, accountId: account.id })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** The statement fails, naming `rule`; the transaction goes on. */
  async function refused(tx: Tx, rule: string, statement: SQLStatement) {
    await expect(
      tx.transaction((sp) => sp.execute(statement)),
    ).rejects.toSatisfy((error: unknown) =>
      String((error as { cause?: unknown }).cause ?? error).includes(rule),
    )
  }
  type SQLStatement = ReturnType<typeof sql>

  const item = (accountId: string, columns: Record<string, unknown> = {}) => {
    const values = {
      account_id: accountId,
      merchant_key: 'STREAMFAKE',
      direction: 'debit',
      name: 'Streamfake',
      is_fixed_cost: true,
      cadence: 'monthly',
      amount_type: 'fixed',
      typical_amount_cents: 999,
      confidence: 1,
      last_seen_date: '2026-11-05',
      ...columns,
    }
    const names = Object.keys(values).map((name) => sql.identifier(name))
    return sql`insert into recurring_items (${sql.join(names, sql`, `)})
      values (${sql.join(
        Object.values(values).map((value) => sql`${value}`),
        sql`, `,
      )})`
  }

  it('keeps a subscription unique by its merchant, clear or by its keyed hash', async () => {
    await inRollback(async (tx, { accountId }) => {
      await tx.execute(item(accountId))
      await refused(
        tx,
        'recurring_items_account_merchant_direction_unique',
        item(accountId),
      )
      await tx.execute(
        item(accountId, {
          merchant_key: UT,
          merchant_key_index: HEX,
          name: UT,
        }),
      )
      await refused(
        tx,
        'recurring_items_account_merchant_direction_unique',
        item(accountId, {
          merchant_key: `${UT}B`,
          merchant_key_index: HEX,
          name: UT,
        }),
      )
    })
  })

  it('refuses a merchant hash that is not hex, or that does not go with an encrypted merchant', async () => {
    await inRollback(async (tx, { accountId }) => {
      await refused(
        tx,
        'recurring_items_merchant_key_index_hex',
        item(accountId, {
          merchant_key: UT,
          merchant_key_index: 'Z'.repeat(64),
        }),
      )
      await refused(
        tx,
        'recurring_items_merchant_key_index_with_encrypted_key',
        item(accountId, { merchant_key_index: HEX }),
      )
      await refused(
        tx,
        'recurring_items_merchant_key_index_with_encrypted_key',
        item(accountId, { merchant_key: UT }),
      )
    })
  })

  it('refuses a clear name or merchant over 255 characters, and a long wallet label or rule', async () => {
    await inRollback(async (tx, { accountId }) => {
      await refused(
        tx,
        'recurring_items_name_length',
        item(accountId, { name: 'x'.repeat(256) }),
      )
      await refused(
        tx,
        'recurring_items_merchant_key_length',
        item(accountId, { merchant_key: 'x'.repeat(256) }),
      )
      const [category] = await tx
        .insert(schema.categoriesTable)
        .values({ name: 'Test', slug: 'test-839', kind: 'expense' })
        .returning({ id: schema.categoriesTable.id })
      await refused(
        tx,
        'categorization_rules_label_pattern_length',
        sql`insert into categorization_rules (position, label_pattern, category_id)
            values (1, ${'x'.repeat(256)}, ${category.id})`,
      )
      await refused(
        tx,
        'categorization_rules_merchant_length',
        sql`insert into categorization_rules (position, label_pattern, category_id, merchant)
            values (1, 'X', ${category.id}, ${'x'.repeat(256)})`,
      )
      const [wallet] = await tx
        .insert(schema.accountsTable)
        .values({ name: 'Wallet', type: 'crypto', cryptoSource: 'wallet' })
        .returning({ id: schema.accountsTable.id })
      await refused(
        tx,
        'crypto_wallet_keys_label_length',
        sql`insert into crypto_wallet_keys
              (account_id, family, public_key, public_key_hash, chains, label)
            values (${wallet.id}, 'evm', ${UT}, ${HEX}, '{ethereum}',
                    ${'x'.repeat(101)})`,
      )
    })
  })

  it('keeps the copies for the expected charges under the key, beside an encrypted name only, and drops them when the name changes alone', async () => {
    await inRollback(async (tx, { accountId }) => {
      await refused(
        tx,
        'recurring_items_expected_copies_encrypted',
        item(accountId, { expected_raw_label: 'Streamfake' }),
      )
      await refused(
        tx,
        'recurring_items_expected_copies_encrypted',
        item(accountId, { expected_merchant: UT }),
      )
      await tx.execute(
        item(accountId, {
          name: UT,
          expected_raw_label: UT,
          expected_merchant: UT,
        }),
      )
      // Written with its copies: kept.
      await tx.execute(sql`update recurring_items
        set name = ${`${UT}2`}, expected_raw_label = ${`${UT}2`},
            expected_merchant = ${`${UT}2`}`)
      const [kept] = await tx.execute<{ copy: string | null }>(
        sql`select expected_raw_label as copy from recurring_items`,
      )
      expect(kept.copy).toBe(`${UT}2`)
      // Written alone: the old copies go.
      await tx.execute(sql`update recurring_items set name = ${`${UT}3`}`)
      const [dropped] = await tx.execute<{
        label: string | null
        merchant: string | null
      }>(sql`select expected_raw_label as label, expected_merchant as merchant
               from recurring_items`)
      expect(dropped).toEqual({ label: null, merchant: null })
    })
  })

  it('accepts an employer under the user key, never in clear', async () => {
    await inRollback(async (tx) => {
      const payslip = (employer: string) => sql`insert into payslips
        (pay_month, employer, employer_hash, gross_cents, net_before_tax_cents,
         income_tax_cents, net_paid_cents, net_taxable_cents, paid_on)
        values ('2026-11', ${employer}, ${HEX}, 300000, 235000, 15000, 220000,
                245000, '2026-11-28')`
      await refused(tx, 'payslips_employer_encrypted', payslip('Employeur'))
      await tx.execute(payslip(UT))
    })
  })

  it('refuses clear text in the new columns once the user moved', async () => {
    await inRollback(async (tx, { id, accountId }) => {
      await tx.insert(userKeysTable).values({
        userId: id,
        publicKey: 'x',
        wrappedPrivateKey: 'uk:v1:a:b',
        textEncryptedAt: new Date(),
      })
      await refused(
        tx,
        'recurring_items.name must be under the user',
        item(accountId, { merchant_key: UT, merchant_key_index: HEX }),
      )
      await refused(
        tx,
        'imports.preview must be under the user',
        sql`insert into imports (account_id, source, file_name, file_hash, preview)
            values (${accountId}, 'cic_csv', 'r.csv', ${HEX}, ${'{"rows":[]}'}::jsonb)`,
      )
      await tx.execute(
        sql`insert into imports (account_id, source, file_name, file_hash, preview)
            values (${accountId}, 'cic_csv', 'r.csv', ${HEX}, to_jsonb(${UT}::text))`,
      )
    })
  })

  it('writes a jsonb value under the key as a JSON string and reads it back; a job cannot', async () => {
    await inRollback(async (tx, { id, accountId }) => {
      const keys: TextKeys = {
        userId: id,
        textKey: randomBytes(32),
        encrypted: true,
      }
      const preview = { rows: [{ rawLabel: 'CB TESTVILLE 839' }] }
      const [created] = await withTextKeys(
        keys,
        async () =>
          await tx
            .insert(schema.importsTable)
            .values({
              accountId,
              source: 'cic_csv',
              fileName: 'releve.csv',
              fileHash: HEX,
              preview: preview as never,
            })
            .returning({ id: schema.importsTable.id }),
      )
      const [raw] = await tx.execute<{ kind: string; value: string }>(
        sql`select jsonb_typeof(preview) as kind, preview #>> '{}' as value
              from imports where id = ${created.id}`,
      )
      expect(raw.kind).toBe('string')
      expect(raw.value).toMatch(/^ut:v1:/)
      expect(raw.value).not.toContain('TESTVILLE')
      const [read] = await withTextKeys(
        keys,
        async () =>
          await tx
            .select({ preview: schema.importsTable.preview })
            .from(schema.importsTable)
            .where(eq(schema.importsTable.id, created.id)),
      )
      expect(read.preview).toEqual(preview)
      await expect(
        withTextKeys(
          { ...keys, textKey: null, job: true },
          async () =>
            await tx
              .select({ preview: schema.importsTable.preview })
              .from(schema.importsTable)
              .where(eq(schema.importsTable.id, created.id)),
        ),
      ).rejects.toBeInstanceOf(TextLockedError)
    })
  })
})
