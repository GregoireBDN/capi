import { DocumentStorage } from '#/documents/document-storage'
import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { ConflictException } from '@nestjs/common'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import type { DatabaseService } from '#/database/database.service'
import {
  DEMO_FRIEND,
  DEMO_EMAIL,
  generateDemoData,
  seedDemoLink,
} from '#/database/demo/demo-data'
import { seedAssistantJournal } from '#/database/demo/demo-assistant'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { instanceClaimTable, usersTable } from '#/database/schema'
import { FakeBank, fakeConsents } from '#/bank-connections/testing/fake-bank'
import { UserService } from './user.service'
import { acceptedTerms } from '#/user/user.schema'

/** The service on `tx`, `bank` holding the bank consents (#1312). */
function userService(tx: Tx, bank = new FakeBank('synthetic')) {
  const database = { db: tx } as unknown as DatabaseService
  return new UserService(
    database,
    new DocumentStorage(),
    fakeConsents(database, [bank]).consents,
  )
}

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** Per-user tables this spec has no row in yet. */
const STILL_EMPTY: string[] = [
  // The demo gives no contact a photo (#1227); a photo goes with its contact
  // (contact-photos.db.spec.ts) and its owner (owner.spec).
  'contact_photos',
  // A document's row needs its file on disk (#789); the files themselves are
  // removed by `DocumentStorage.removeUser` (documents.http.spec.ts).
  'documents',
  // Written by `FuelMonthsJob` only, never by the demo seed (#963).
  'fuel_months',
  // A saved format's mapping is checked by the database against its headers;
  // its only link to the user is the cascading `user_id` that owner.spec checks.
  'import_profiles',
  // Nor the account its own (#1580): it goes with its owner (owner.spec).
  'user_photos',
]

describe.skipIf(!process.env.DATABASE_URL)('deleting an account (#547)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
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

  /** Rows per table with a `user_id`, read as the tables' owner. */
  async function rowsPerTable(tx: Tx, userId: string) {
    await tx.execute(sql`reset role`)
    const tables = await tx.execute<{ name: string }>(sql`
      select c.table_name as name
        from information_schema.columns c
        join information_schema.tables t
          on t.table_schema = c.table_schema and t.table_name = c.table_name
       where c.table_schema = 'public' and c.column_name = 'user_id'
         and t.table_type = 'BASE TABLE'
       order by c.table_name
    `)
    const counts: Record<string, number> = {}
    for (const { name } of tables) {
      const [row] = await tx.execute<{ n: number }>(
        sql`select count(*)::int as n from ${sql.identifier(name)} where user_id = ${userId}`,
      )
      counts[name] = row.n
    }
    return counts
  }

  /**
   * What the demo doesn't write: a closed month's notes, the
   * sign-in tables, a dashboard element, the invitation that brought the
   * friend in. Synthetic values only.
   */
  async function addTheRest(tx: Tx, friend: string, admin: string) {
    await setOwner(tx, friend)
    // A share paid ahead of its charge (#1038): a cent of money in with room.
    await tx.execute(sql`
      insert into receivable_advances
        (user_id, contact_id, recurring_item_id, due_month, transaction_id, amount_cents, paid_on)
      select ${friend}, r.share_contact_id, r.id, date_trunc('month', t.booking_date)::date,
             t.id, 1, t.booking_date
      from recurring_items r
      join transactions t on t.user_id = r.user_id and t.amount_cents > 0
        and t.account_id is not null
        and abs(t.amount_cents) > coalesce((select sum(p.amount_cents) from receivable_payments p
          where p.transaction_id = t.id), 0)
      where r.user_id = ${friend} and r.share_contact_id is not null
        and r.direction = 'debit'
      limit 1
    `)
    await tx.execute(sql`
      insert into month_closes (user_id, month, notes) values (${friend}, '2026-10', 'enc:v1:dev:note-fictive');
    `)
    // A transfer kept for « Remboursements à lier » (#1374).
    await tx.execute(sql`
      insert into repayments_to_link (user_id, transaction_id)
      select ${friend}, t.id from transactions t
      where t.user_id = ${friend} and t.amount_cents > 0
        and t.account_id is not null
      limit 1
    `)
    // A dividend found, said not received (#1658).
    await tx.execute(sql`
      insert into dividend_refusals (user_id, account_id, announced_id)
      select ${friend}, a.id, d.id from accounts a
      join announced_dividends d on d.user_id = a.user_id
      where a.user_id = ${friend} and a.type = 'brokerage'
      limit 1
    `)
    // A phone card placed on an account (#1018).
    await tx.execute(sql`
      insert into capture_cards (user_id, name, account_id)
      select ${friend}, 'enc:v1:dev:carte-fictive', a.id from accounts a
      where a.user_id = ${friend} and a.type = 'checking'
      limit 1
    `)
    // A category always shared with someone (#1879), never one that fills a
    // fuel pot: the database refuses it.
    await tx.execute(sql`
      insert into category_shares (user_id, category_id, contact_id, bps, starts_on)
      select ${friend}, c.id, o.id, 5000, '2026-10-01'
      from categories c join contacts o on o.user_id = c.user_id
      where c.user_id = ${friend} and c.kind = 'expense'
        and not exists (select 1 from fuel_share_categories f where f.category_id = c.id)
      limit 1
    `)
    // A way of the phone that noted a payment (#1781).
    await tx.execute(sql`
      insert into capture_ways (user_id, source) values (${friend}, 'dictation')
    `)
    // A message of the admin's that names them, seen once (#1850).
    const [{ announcementId }] = await tx
      .insert(schema.announcementsTable)
      .values({
        kind: 'code',
        audience: 'picked',
        repeat: 'once',
        startsOn: '2026-10-01',
        endsOn: '2026-10-07',
      })
      .returning({ announcementId: schema.announcementsTable.id })
    await tx
      .insert(schema.announcementPeopleTable)
      .values({ announcementId, userId: friend, audience: 'picked' })
    await tx
      .insert(schema.announcementViewsTable)
      .values({ announcementId, userId: friend, lastShownOn: '2026-10-01' })
    // « Saisie automatique » offered once (#1866).
    await tx
      .insert(schema.captureInvitesTable)
      .values({ userId: friend, timesShown: 1, lastShownOn: '2026-10-01' })
    // A bank connection and the account it opens (#1312).
    const [connection] = await tx
      .insert(schema.bankConnectionsTable)
      .values({
        provider: 'synthetic',
        bankName: 'Banque fictive',
        bankCountry: 'FR',
        state: 'active',
        consentRef: 'consentement-fictif',
        validUntil: sql`now() + interval '1 day'`,
      })
      .returning({ id: schema.bankConnectionsTable.id })
    await tx.insert(schema.bankConnectionAccountsTable).values({
      connectionId: connection.id,
      accountRef: 'compte-fictif',
      kind: 'checking',
      currency: 'EUR',
    })
    // A user's own crypto price and ticker alias (#821).
    await tx.execute(sql`
      insert into crypto_manual_prices (user_id, asset_id, price_eur, set_at)
      values (${friend}, 'zz-coin', 1, now())
    `)
    await tx.execute(sql`
      insert into crypto_asset_aliases (user_id, ticker, asset_id, symbol, name)
      values (${friend}, 'ZZC', 'zz-coin', 'ZZC', 'Pièce fictive')
    `)
    await tx.execute(sql`
      insert into refresh_tokens (user_id, family_id, token_hash, expires_at)
      values (${friend}, gen_random_uuid(), 'hash-fictif-547', now() + interval '1 day')
    `)
    await tx.execute(sql`
      insert into personal_access_tokens (user_id, name, token_hash, token_prefix, scope)
      values (${friend}, 'Jeton fictif', repeat('a', 64), 'fin_pat_aaaa', 'read')
    `)
    await tx.execute(sql`
      insert into webauthn_credentials (user_id, credential_id, public_key, device_type, name)
      values (${friend}, 'credential-fictif-547', 'cle-fictive', 'singleDevice', 'Clé fictive')
    `)
    // The friend's data key (#745), only wrapped.
    await tx.execute(sql`
      insert into user_keys (user_id, public_key, wrapped_private_key)
      values (${friend}, 'cle-publique-fictive', 'uk:v1:iv:fictif')
    `)
    await tx.execute(sql`
      insert into user_key_wrappers (user_id, kind, salt, kdf, wrapped_key)
      values (${friend}, 'recovery', 'sel', 'hkdf-sha256', 'uk:v1:iv:fictif')
    `)
    // #896: a linked Google account (a keyed hash of its id).
    await tx.execute(sql`
      insert into user_identities (user_id, provider, subject_key)
      values (${friend}, 'google', repeat('e', 64))
    `)
    // #566: an authenticator app, a recovery code, an email code.
    await tx.execute(sql`
      insert into totp_factors (user_id, secret, confirmed_at)
      values (${friend}, 'enc:v1:dev:secret-fictif', now())
    `)
    await tx.execute(sql`
      insert into recovery_codes (user_id, code_hash)
      values (${friend}, repeat('c', 64))
    `)
    await tx.execute(sql`
      insert into email_sign_in_codes (user_id, code_hash, expires_at)
      values (${friend}, repeat('d', 64), now() + interval '10 minutes')
    `)
    await tx.execute(sql`
      insert into invitations (user_id, invited_by, code_hash, expires_at, used_at)
      values (${friend}, ${admin}, repeat('b', 64), now() + interval '1 day', now())
    `)
    await tx.execute(sql`
      with widget as (
        insert into dashboard_widgets (user_id, type, position, accounts_chosen)
        values (${friend}, 'balances', 0, true) returning id
      )
      insert into dashboard_widget_accounts (user_id, widget_id, account_id, position)
      select ${friend}, widget.id, accounts.id, 0
        from widget, accounts where accounts.user_id = ${friend} limit 1
    `)
    await tx.execute(sql`
      with widget as (
        insert into dashboard_widgets (user_id, type, position, categories_chosen)
        values (${friend}, 'tracked_budgets', 1, true) returning id
      )
      insert into dashboard_widget_categories (user_id, widget_id, category_id, position)
      select ${friend}, widget.id, categories.id, 0
        from widget, categories
       where categories.user_id = ${friend} and categories.kind = 'expense'
       limit 1
    `)
    await tx.execute(sql`
      with widget as (
        insert into dashboard_widgets (user_id, type, position, envelopes_chosen)
        values (${friend}, 'envelopes', 2, true) returning id
      )
      insert into dashboard_widget_envelopes (user_id, widget_id, envelope_id)
      select ${friend}, widget.id, envelopes.id
        from widget, envelopes where envelopes.user_id = ${friend} limit 1
    `)
    await tx.execute(sql`
      insert into envelope_offer_dismissals (user_id, transaction_id)
      select ${friend}, id from transactions where user_id = ${friend} limit 1
    `)
    await tx.execute(sql`
      insert into deleted_default_categories (user_id, slug) values (${friend}, 'slug-fictif')
    `)
    // #721: a device, the quiet hours, a kind's choice, a waiting notification.
    await tx.execute(sql`
      insert into push_subscriptions (user_id, endpoint, p256dh, auth, device_name)
      values (${friend}, 'https://fcm.googleapis.com/fcm/send/547', repeat('B', 87), repeat('a', 22), 'iPhone')
    `)
    // #1501: a phone the installed app notifies.
    await tx.execute(sql`
      insert into native_devices (user_id, token, model, environment, device_name)
      values (${friend}, repeat('a', 64), 'iphone', 'production', 'iPhone')
    `)
    await tx.execute(sql`
      insert into notification_preferences (user_id) values (${friend})
    `)
    await tx.execute(sql`
      insert into notification_settings (user_id, kind, enabled, channel)
      values (${friend}, 'budget_over', false, 'push')
    `)
    await tx.execute(sql`
      insert into notification_queue (user_id, kind, title, url, channel, digest, deliver_after)
      values (${friend}, 'budget_over', 'Budget dépassé', '/budget', 'push', true, now())
    `)
    // #725: a budget notice narrowed to a category, an alert already told.
    await tx.execute(sql`
      insert into notification_scopes (user_id, kind, category_id)
      select ${friend}, 'budget_almost_reached', id
        from categories where user_id = ${friend} and kind = 'expense' limit 1
    `)
    await tx.execute(sql`
      insert into notification_alerts (user_id, kind, subject)
      values (${friend}, 'budget_over', '2026-12')
    `)
    for (const table of [
      'email_verification_tokens',
      'password_reset_tokens',
    ]) {
      await tx.execute(sql`
        insert into ${sql.identifier(table)} (user_id, token_hash, expires_at)
        values (${friend}, ${`${table}-fictif`}, now() + interval '1 hour')
      `)
    }
    await tx.execute(sql`
      insert into webauthn_challenges (user_id, purpose, challenge, expires_at)
      values (${friend}, 'registration', 'defi-fictif-547', now() + interval '5 minutes')
    `)
    await tx.execute(sql`
      with client as (
        insert into oauth_clients (client_id, client_name, redirect_uris)
        values ('client-fictif-547', 'Client fictif', array['https://client.example.test/cb'])
        returning id
      ), grant_row as (
        insert into oauth_grants (user_id, client_id, scope, resource, expires_at)
        select ${friend}, client.id, 'read', 'https://capi.example.test/mcp', now() + interval '1 day'
          from client
      )
      insert into oauth_authorization_codes
        (code_hash, client_id, user_id, redirect_uri, code_challenge, scope, resource, expires_at)
      select repeat('c', 64), client.id, ${friend}, 'https://client.example.test/cb',
             'defi-pkce-fictif', 'read', 'https://capi.example.test/mcp', now() + interval '1 minute'
        from client
    `)
    await tx.execute(sql`
      with wallet as (
        select id from accounts where user_id = ${friend} and type = 'crypto' limit 1
      ), token as (
        insert into crypto_wallet_tokens (user_id, account_id, asset_id, symbol, name)
        select ${friend}, wallet.id, 'jeton-fictif', 'FIC', 'Jeton fictif' from wallet
      ), wallet_key as (
        insert into crypto_wallet_keys (user_id, account_id, family, public_key, public_key_hash, chains)
        select ${friend}, wallet.id, 'bitcoin', 'enc:v1:dev:cle-publique-fictive', repeat('a', 64), array['bitcoin']::crypto_chain[]
          from wallet
        returning id
      ), scan as (
        insert into crypto_bitcoin_scans (user_id, key_id, address_type)
        select ${friend}, wallet_key.id, 'native_segwit' from wallet_key
        returning id
      )
      insert into crypto_bitcoin_scan_addresses
        (user_id, scan_id, branch, address_index, used, balance_sats, read_at)
      select ${friend}, scan.id, 0, 0, true, 1000, now() from scan
    `)
  }

  // Two full demo users: slower than one on CI runners.
  it('leaves no row of the deleted user and keeps the other user whole', async () => {
    await inRollback(async (tx) => {
      const today = '2026-11-16'
      // As the demo seed writes: each user's services see their own rows.
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      await generateDemoData(tx, { today, bcryptRounds: 4 })
      // The demo owner holds the data; the admin account beside it, none
      // (#704).
      const [admin] = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.email, DEMO_EMAIL))
      await generateDemoData(tx, { today, bcryptRounds: 4, user: DEMO_FRIEND })
      await tx.execute(sql`reset role`)
      const [friend] = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.email, DEMO_FRIEND.email))

      await addTheRest(tx, friend.id, admin.id)
      // Linked to each other (#561).
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      await seedDemoLink(tx, admin.id, friend.id)
      // An assistant's key and its journal (#1058).
      await seedAssistantJournal(tx, friend.id, today)
      await tx.execute(sql`reset role`)

      const friendBefore = await rowsPerTable(tx, friend.id)
      const adminBefore = await rowsPerTable(tx, admin.id)
      // The demo fills most tables: the spec would prove little otherwise.
      const empty = Object.entries(friendBefore)
        .filter(([, n]) => n === 0)
        .map(([name]) => name)
      // Tables the demo and `addTheRest` leave empty; a new table shows up
      // here until the spec gives it a row.
      expect(empty).toEqual(STILL_EMPTY)

      // As the API runs the request: the friend's scope, as capi_app.
      await setOwner(tx, friend.id)
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const bank = new FakeBank('synthetic')
      await userService(tx, bank).remove(friend.id)
      expect(bank.ended).toEqual(['consentement-fictif'])

      const friendAfter = await rowsPerTable(tx, friend.id)
      expect(Object.entries(friendAfter).filter(([, n]) => n > 0)).toEqual([])
      expect(await rowsPerTable(tx, admin.id)).toEqual(adminBefore)
      const left = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, friend.id))
      expect(left).toEqual([])
    })
  }, 60_000)

  async function newUser(tx: Tx, email: string, role: 'admin' | 'user') {
    const [created] = await tx
      .insert(usersTable)
      .values({ ...acceptedTerms(), email, name: 'Utilisateur fictif', role })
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

  /** Starts from an instance that never had an account (rolled back). */
  async function emptyInstance(tx: Tx) {
    await tx.delete(usersTable)
    await tx.delete(instanceClaimTable)
  }

  it('refuses the last admin while other users exist, then lets them go last', async () => {
    await inRollback(async (tx) => {
      await emptyInstance(tx)
      const admin = await newUser(tx, 'admin@capi.test', 'admin')
      const friend = await newUser(tx, 'ami@capi.test', 'user')
      const service = userService(tx)

      await expect(service.remove(admin)).rejects.toThrow(ConflictException)
      // Whatever the write path: the database refuses it too.
      await refused(tx, '23514', (nested) =>
        nested.delete(usersTable).where(eq(usersTable.id, admin)),
      )
      await refused(tx, '23514', (nested) =>
        nested
          .update(usersTable)
          .set({ role: 'user' })
          .where(eq(usersTable.id, admin)),
      )

      // A second admin, or no one else left: the admin may go.
      await service.remove(friend)
      await service.remove(admin)
      expect(await tx.select().from(usersTable)).toEqual([])
    })
  })

  it('lets an admin go when another admin stays', async () => {
    await inRollback(async (tx) => {
      await emptyInstance(tx)
      const first = await newUser(tx, 'admin@capi.test', 'admin')
      await newUser(tx, 'admin2@capi.test', 'admin')
      await newUser(tx, 'ami@capi.test', 'user')
      const service = userService(tx)
      await service.remove(first)
      expect(await tx.select().from(usersTable)).toHaveLength(2)
    })
  })

  it('never reopens sign-up by deleting the last account', async () => {
    await inRollback(async (tx) => {
      await emptyInstance(tx)
      // The very first account is accepted, and claims the instance.
      const first = await newUser(tx, 'premier@capi.test', 'admin')
      expect(await tx.select().from(instanceClaimTable)).toHaveLength(1)

      await userService(tx).remove(first)
      expect(await tx.select().from(usersTable)).toEqual([])
      expect(await tx.select().from(instanceClaimTable)).toHaveLength(1)
      // Whoever comes next is refused by the database itself.
      await refused(tx, '23514', (nested) =>
        newUser(nested, 'suivant@capi.test', 'admin'),
      )
      // Only the operator's deletion of the claim reopens it.
      await tx.delete(instanceClaimTable)
      await newUser(tx, 'suivant@capi.test', 'admin')
    })
  })

  it('claims the instance once', async () => {
    await inRollback(async (tx) => {
      await emptyInstance(tx)
      await newUser(tx, 'premier@capi.test', 'admin')
      await newUser(tx, 'second@capi.test', 'user')
      expect(await tx.select().from(instanceClaimTable)).toHaveLength(1)
    })
  })
})
