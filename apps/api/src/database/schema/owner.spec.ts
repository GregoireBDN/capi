import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import { setOwner } from '#/database/owner-scope'
import { asSpecOwner } from '#/database/testing/spec-owner'
import * as schema from './index'
import { SHARED_TABLES } from './shared-tables'
import {
  accountsTable,
  appSettingsTable,
  balanceSnapshotsTable,
  categoriesTable,
  monthClosesTable,
  transactionsTable,
  usersTable,
} from './index'
import { acceptedTerms } from '#/user/user.schema'

/**
 * Every private row names its owner (ADR 0009, #555). Synthetic rows only;
 * every test runs in a transaction that is rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/**
 * Tables without an owner, on purpose (ADR 0009 §1): public market data, and
 * the identity tables, already per user and read before a user is known.
 */
const WITHOUT_OWNER = new Set([
  // Global reference data.
  'crypto_prices',
  'crypto_price_history',
  'securities',
  // Identity.
  'users',
  'refresh_tokens',
  'password_reset_tokens',
  'email_verification_tokens',
  'webauthn_credentials',
  'webauthn_challenges',
  // The second step after the password (#566).
  'totp_factors',
  'recovery_codes',
  'email_sign_in_codes',
  // Outside accounts (#896), read at sign-in before a user is known.
  'user_identities',
  'personal_access_tokens',
  'access_token_audit',
  'oauth_clients',
  'oauth_grants',
  'oauth_authorization_codes',
  'oauth_tokens',
  'oauth_audit',
  'invitations',
  // Each user's wrapped keys (#745), read at sign-in before a user is known.
  'user_keys',
  'user_key_wrappers',
  // Per address, known or not, before anyone signs in (#565): no owner.
  'password_sign_in_attempts',
  // The admin's journal (#560): ids only, the instance's, not a user's data.
  'admin_audit',
  // The testers' counters (#1523): written while someone signs in, read by
  // the admin; closed names only, and `usage_counts` has no user at all.
  'usage_days',
  'usage_blocks',
  'usage_counts',
  // The admin's messages to some users (#1850): the instance's words, whom
  // they are for and who saw them, read across users by the admin.
  'announcements',
  'announcement_people',
  'announcement_views',
  // Which of those that come by themselves the admin stopped (#1866).
  'stopped_invites',
  // The database access log (#743): the instance's, the same for every user.
  'database_accesses',
  // Shared between two users, with a members policy (ADR 0009 § 5, #561).
  ...SHARED_TABLES,
  // Whether the instance ever had an account (#547), kept when none is left.
  'instance_claim',
  // The server's Web Push key pair (#721), one for the instance.
  'web_push_keys',
])

describe.skipIf(!process.env.DATABASE_URL)('row owners (ADR 0009)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function user(tx: Tx, email: string) {
    const [created] = await tx
      .insert(usersTable)
      .values({ ...acceptedTerms(), email, name: 'Utilisateur fictif' })
      .returning({ id: usersTable.id })
    return created.id
  }

  /** `write` fails with the Postgres error `code`, in a savepoint. */
  async function refused(
    tx: Tx,
    code: string,
    write: (nested: Tx) => Promise<unknown>,
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code } })
  }

  it('gives every private table an owner that cannot be null', async () => {
    const tables = await db.execute<{
      table_name: string
      nullable: string | null
      fk_on_delete: string | null
    }>(sql`
      select t.table_name,
             c.is_nullable as nullable,
             (select case k.confdeltype when 'c' then 'CASCADE' else k.confdeltype::text end
                from pg_constraint k
               where k.conrelid = ('public.' || t.table_name)::regclass
                 and k.contype = 'f'
                 and k.confrelid = 'public.users'::regclass
                 and k.conkey = array[(select attnum from pg_attribute
                                        where attrelid = k.conrelid
                                          and attname = 'user_id')]
               limit 1) as fk_on_delete
        from information_schema.tables t
        left join information_schema.columns c
          on c.table_schema = t.table_schema
         and c.table_name = t.table_name
         and c.column_name = 'user_id'
       where t.table_schema = 'public'
         and t.table_type = 'BASE TABLE'
         and t.table_name <> '__drizzle_migrations'
       order by t.table_name
    `)
    const unowned = tables
      .filter((t) => !WITHOUT_OWNER.has(t.table_name))
      .filter((t) => t.nullable !== 'NO' || t.fk_on_delete !== 'CASCADE')
      .map((t) => t.table_name)
    // A new private table needs `userId: ownerColumn()`; a new global or
    // identity table goes in WITHOUT_OWNER with its reason (ADR 0009 §1).
    expect(unowned).toEqual([])
    expect(tables.filter((t) => !WITHOUT_OWNER.has(t.table_name))).toHaveLength(
      81,
    )
  })

  it('refuses every private row to an admin account (#704)', async () => {
    const missing = await db.execute<{ table_name: string }>(sql`
      select p.tablename as table_name
        from pg_policies p
       where p.schemaname = 'public'
         and p.policyname = p.tablename || '_owner'
         and not exists (
           select 1 from pg_trigger t
            where t.tgrelid = ('public.' || p.tablename)::regclass
              and t.tgname = p.tablename || '_not_for_admins'
         )
    `)
    expect(missing.map((row) => row.table_name)).toEqual([])
  })

  it('fills the owner from the request scope', async () => {
    await inRollback(async (tx) => {
      const first = await user(tx, 'premier@capi.test')
      const second = await user(tx, 'second@capi.test')
      await setOwner(tx, second)
      const [created] = await tx
        .insert(accountsTable)
        .values({ name: 'Compte fictif', type: 'checking' })
        .returning({ userId: accountsTable.userId })
      expect(created.userId).toBe(second)
      expect(created.userId).not.toBe(first)
    })
  })

  it('refuses a row without an owner, even with a single user (#559)', async () => {
    await inRollback(async (tx) => {
      await user(tx, 'seul@capi.test')
      await refused(tx, '23502', (nested) =>
        nested
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' }),
      )
    })
  })

  it('refuses a row without an owner when several users exist', async () => {
    await inRollback(async (tx) => {
      await user(tx, 'premier@capi.test')
      await user(tx, 'second@capi.test')
      await refused(tx, '23502', (nested) =>
        nested
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' }),
      )
    })
  })

  it('deletes what a user owns with the user', async () => {
    await inRollback(async (tx) => {
      const owner = await asSpecOwner(tx)
      await tx
        .insert(accountsTable)
        .values({ name: 'Compte fictif', type: 'checking' })
      await tx.delete(usersTable).where(eq(usersTable.id, owner))
      const left = await tx
        .select()
        .from(accountsTable)
        .where(eq(accountsTable.userId, owner))
      expect(left).toEqual([])
    })
  })

  it('keeps slugs, setting keys and months unique per user, not across users', async () => {
    await inRollback(async (tx) => {
      const first = await user(tx, 'premier@capi.test')
      const second = await user(tx, 'second@capi.test')
      for (const owner of [first, second]) {
        await setOwner(tx, owner)
        await tx.insert(categoriesTable).values({
          slug: 'courses-fictives',
          name: 'Courses fictives',
          kind: 'expense',
        })
        await tx
          .insert(appSettingsTable)
          .values({ key: 'savings.monthly_target_cents', value: 10_000 })
        await tx.insert(monthClosesTable).values({ month: '2026-10' })
      }
      await refused(tx, '23505', (nested) =>
        nested.insert(categoriesTable).values({
          slug: 'courses-fictives',
          name: 'Autres courses fictives',
          kind: 'expense',
        }),
      )
      await refused(tx, '23505', (nested) =>
        nested
          .insert(appSettingsTable)
          .values({ key: 'savings.monthly_target_cents', value: 1 }),
      )
      await refused(tx, '23505', (nested) =>
        nested.insert(monthClosesTable).values({ month: '2026-10' }),
      )
    })
  })
  it('pairs every link between private rows with a key on the owner', async () => {
    const links = await db.execute<{ link: string; paired: boolean }>(sql`
      select single.conrelid::regclass || '.' || a.attname as link,
             exists (
               select 1 from pg_constraint pair
                where pair.contype = 'f'
                  and pair.conrelid = single.conrelid
                  and pair.confrelid = single.confrelid
                  and pair.conkey = array[single.conkey[1],
                        (select attnum from pg_attribute
                          where attrelid = single.conrelid and attname = 'user_id')]
                  and pair.confdeltype = single.confdeltype
             ) as paired
        from pg_constraint single
        join pg_attribute a
          on a.attrelid = single.conrelid and a.attnum = single.conkey[1]
       where single.contype = 'f'
         and cardinality(single.conkey) = 1
         and a.attname <> 'user_id'
         and exists (select 1 from pg_attribute o
                      where o.attrelid = single.conrelid and o.attname = 'user_id')
         and exists (select 1 from pg_attribute o
                      where o.attrelid = single.confrelid and o.attname = 'user_id')
         and single.confrelid <> 'public.users'::regclass
       order by 1
    `)
    // A new link between private tables needs its composite key
    // `(x_id, user_id) -> parent (id, user_id)`, same ON DELETE (0059).
    const privateLinks = links.filter(
      (l) => !WITHOUT_OWNER.has(l.link.split('.')[0]),
    )
    expect(privateLinks.filter((l) => !l.paired).map((l) => l.link)).toEqual([])
    expect(privateLinks.length).toBeGreaterThanOrEqual(57)
  })

  it("refuses a row pointing at another user's row", async () => {
    await inRollback(async (tx) => {
      const first = await user(tx, 'premier@capi.test')
      const second = await user(tx, 'second@capi.test')
      await setOwner(tx, first)
      const [mine] = await tx
        .insert(accountsTable)
        .values({ name: 'Compte fictif', type: 'checking' })
        .returning({ id: accountsTable.id })
      const [category] = await tx
        .insert(categoriesTable)
        .values({
          slug: 'courses-fictives',
          name: 'Courses fictives',
          kind: 'expense',
        })
        .returning({ id: categoriesTable.id })
      await setOwner(tx, second)
      await refused(tx, '23503', (nested) =>
        nested.insert(balanceSnapshotsTable).values({
          accountId: mine.id,
          date: '2026-10-31',
          valueCents: 10_000,
        }),
      )
      const [theirs] = await tx
        .insert(accountsTable)
        .values({ name: 'Autre compte fictif', type: 'checking' })
        .returning({ id: accountsTable.id })
      await refused(tx, '23503', (nested) =>
        nested.insert(transactionsTable).values({
          accountId: theirs.id,
          categoryId: category.id,
          bookingDate: '2026-10-15',
          amountCents: -1_250,
          rawLabel: 'PAIEMENT FICTIF',
          kind: 'expense',
          manual: true,
          dedupeHash: 'manual:00000000-0000-4000-8000-000000000001',
        }),
      )
    })
  })

  it('keeps the owner when a deleted row clears a link', async () => {
    await inRollback(async (tx) => {
      const owner = await asSpecOwner(tx)
      const [checking, savings] = await tx
        .insert(accountsTable)
        .values([
          { name: 'Compte fictif', type: 'checking' },
          { name: 'Livret fictif', type: 'savings' },
        ])
        .returning({ id: accountsTable.id })
      const [transfer] = await tx
        .insert(transactionsTable)
        .values({
          accountId: checking.id,
          counterpartAccountId: savings.id,
          bookingDate: '2026-10-15',
          amountCents: -5_000,
          rawLabel: 'VIREMENT FICTIF',
          kind: 'transfer',
          manual: true,
          dedupeHash: 'manual:00000000-0000-4000-8000-000000000002',
        })
        .returning({ id: transactionsTable.id })
      await tx.delete(accountsTable).where(eq(accountsTable.id, savings.id))
      const [after] = await tx
        .select({
          counterpart: transactionsTable.counterpartAccountId,
          userId: transactionsTable.userId,
        })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, transfer.id))
      expect(after).toEqual({ counterpart: null, userId: owner })
    })
  })

  describe('row-level security (#557)', () => {
    const asApp = (tx: Tx) => tx.execute(sql.raw(`set local role ${APP_ROLE}`))

    it('locks every private table, the owner included, and the view reads as its reader', async () => {
      const tables = await db.execute<{
        table_name: string
        enabled: boolean
        forced: boolean
        policies: string[] | null
      }>(sql`
        select c.relname as table_name,
               c.relrowsecurity as enabled,
               c.relforcerowsecurity as forced,
               (select array_agg(p.polname || ':' || p.polcmd::text || ':' ||
                                 coalesce(pg_get_expr(p.polqual, p.polrelid), 'null') || ':' ||
                                 coalesce(pg_get_expr(p.polwithcheck, p.polrelid), 'null'))
                  from pg_policy p where p.polrelid = c.oid) as policies
          from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and c.relname <> '__drizzle_migrations'
         order by 1
      `)
      const admin =
        "(EXISTS ( SELECT 1 FROM users WHERE ((users.id = ( SELECT app_user_id() AS app_user_id)) AND (users.role = 'admin'::user_role))))"
      const expected = (table: string) => [
        // What a tester sends to the admin (#1685): the only private rows
        // someone else reads, an admin account and nobody else.
        ...(table === 'tester_feedback'
          ? [`${table}_admin:*:${admin}:${admin}`]
          : []),
        `${table}_owner:*:(user_id = ( SELECT app_user_id() AS app_user_id)):(user_id = ( SELECT app_user_id() AS app_user_id))`,
      ]
      const oneLine = (policy: string) => policy.replace(/\s+/g, ' ')
      const wrong = tables
        .filter((t) => !WITHOUT_OWNER.has(t.table_name))
        .filter(
          (t) =>
            !t.enabled ||
            !t.forced ||
            JSON.stringify(t.policies?.map(oneLine).sort()) !==
              JSON.stringify(expected(t.table_name)),
        )
        .map((t) => t.table_name)
      // A new private table needs, in its migration: ENABLE and FORCE ROW
      // LEVEL SECURITY and its "<table>_owner" policy (see 0060).
      expect(wrong).toEqual([])
      // Global and identity tables stay readable before a user is known;
      // the reference data a user's request may not change (#821) is read
      // by all and written by the price feed (no user) or, for securities,
      // only added to.
      const shared = new Set<string>(SHARED_TABLES)
      const reference: Record<string, string[]> = {
        crypto_price_history: [
          'crypto_price_history_feed:*:(( SELECT app_user_id() AS app_user_id) IS NULL):(( SELECT app_user_id() AS app_user_id) IS NULL)',
          'crypto_price_history_read:r:true:null',
        ],
        crypto_prices: [
          'crypto_prices_feed:*:(( SELECT app_user_id() AS app_user_id) IS NULL):(( SELECT app_user_id() AS app_user_id) IS NULL)',
          'crypto_prices_read:r:true:null',
        ],
        securities: [
          'securities_add:a:null:true',
          'securities_read:r:true:null',
        ],
      }
      expect(
        tables
          .filter((t) => reference[t.table_name])
          .map((t) => ({
            table: t.table_name,
            enabled: t.enabled,
            policies: [...(t.policies ?? [])].sort(),
          })),
      ).toEqual(
        Object.keys(reference)
          .sort()
          .map((table) => ({
            table,
            enabled: true,
            policies: reference[table],
          })),
      )
      expect(
        tables
          .filter(
            (t) =>
              WITHOUT_OWNER.has(t.table_name) &&
              !shared.has(t.table_name) &&
              !reference[t.table_name] &&
              t.enabled,
          )
          .map((t) => t.table_name),
      ).toEqual([])
      // Shared tables (#561): locked, forced, read by their members only.
      expect(
        tables
          .filter((t) => shared.has(t.table_name))
          .map((t) => ({
            table: t.table_name,
            locked: t.enabled && t.forced,
            policies: (t.policies ?? []).map((p) => p.split(':')[0]),
          })),
      ).toEqual(
        SHARED_TABLES.map((table) => ({
          table,
          locked: true,
          policies: [`${table}_members`],
        })),
      )

      const views = await db.execute<{
        name: string
        options: string[] | null
      }>(sql`
        select c.relname as name, c.reloptions as options
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'v'
      `)
      expect(
        views
          .filter((v) => !(v.options ?? []).includes('security_invoker=true'))
          .map((v) => v.name),
      ).toEqual([])
    })

    it('connects the API as a role the policies hold', async () => {
      const [role] = await db.execute<{
        super: boolean
        bypass: boolean
        owns: number
        definers: number
      }>(sql`
        select r.rolsuper as super, r.rolbypassrls as bypass,
               (select count(*)::int from pg_class c
                  join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relowner = r.oid) as owns,
               (select count(*)::int from pg_proc p
                  join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.prosecdef) as definers
          from pg_roles r where r.rolname = ${APP_ROLE}
      `)
      expect(role).toEqual({
        super: false,
        bypass: false,
        owns: 0,
        definers: 0,
      })
    })

    it("shows, changes and deletes only the user's own rows", async () => {
      await inRollback(async (tx) => {
        const first = await user(tx, 'premier@capi.test')
        const second = await user(tx, 'second@capi.test')
        await setOwner(tx, first)
        const [mine] = await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
          .returning({ id: accountsTable.id })
        await tx.insert(transactionsTable).values({
          accountId: mine.id,
          bookingDate: '2026-10-15',
          amountCents: -1_250,
          rawLabel: 'PAIEMENT FICTIF',
          kind: 'expense',
          manual: true,
          dedupeHash: 'manual:00000000-0000-4000-8000-000000000003',
        })
        await asApp(tx)
        await setOwner(tx, second)

        expect(await tx.select().from(accountsTable)).toEqual([])
        expect(
          await tx.execute(sql`select * from transaction_lines`),
        ).toHaveLength(0)
        const changed = await tx
          .update(accountsTable)
          .set({ name: 'Volé' })
          .where(eq(accountsTable.id, mine.id))
          .returning()
        expect(changed).toEqual([])
        const deleted = await tx
          .delete(accountsTable)
          .where(eq(accountsTable.id, mine.id))
          .returning()
        expect(deleted).toEqual([])
        // Writing a row in someone else's name.
        await refused(tx, '42501', (nested) =>
          nested
            .insert(accountsTable)
            .values({ name: 'Compte fictif', type: 'checking', userId: first }),
        )

        await setOwner(tx, first)
        const [own] = await tx.select().from(accountsTable)
        expect(own).toMatchObject({ id: mine.id, name: 'Compte fictif' })
        expect(
          await tx.execute(sql`select * from transaction_lines`),
        ).toHaveLength(1)
        // Handing a row over to someone else.
        await refused(tx, '42501', (nested) =>
          nested
            .update(accountsTable)
            .set({ userId: second })
            .where(eq(accountsTable.id, mine.id)),
        )
      })
    })

    it('still deletes everything a user owns with the user', async () => {
      await inRollback(async (tx) => {
        const owner = await user(tx, 'seul@capi.test')
        await setOwner(tx, owner)
        await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
        await asApp(tx)
        await tx.delete(usersTable).where(eq(usersTable.id, owner))
        await tx.execute(sql`reset role`)
        expect(
          await tx
            .select()
            .from(accountsTable)
            .where(eq(accountsTable.userId, owner)),
        ).toEqual([])
      })
    })
  })
})
