import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  budgetsTable,
  categoriesTable,
  contactLinksTable,
  contactsTable,
  cryptoHoldingsTable,
  personalAccessTokensTable,
  refreshTokensTable,
  sharedBudgetLinesTable,
  sharedBudgetMonthsTable,
  sharedBudgetSpendingTable,
  sharedBudgetsTable,
  sharedClaimsTable,
  transactionsTable,
  usersTable,
  webauthnCredentialsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { bankRows } from '#/transactions/testing/bank-rows'
import { eq } from 'drizzle-orm'
import { extraFiles, NOT_EXPORTED } from './account-and-shared'
import { DataExportService } from './data-export.service'
import { unzip } from './zip'
import { acceptedTerms } from '#/user/user.schema'

/**
 * « Télécharger mes données » (#548) against the migrated test database:
 * every private table is in the archive, amounts are exact, text cells are
 * neutralised against formulas, and another user's rows never show. Every
 * test runs in a transaction that is rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-29T23:30:00Z') // already the 30th in Paris
const FORMULA = '=HYPERLINK("https://exemple.test";"Voir")'

describe.skipIf(!process.env.DATABASE_URL)('Data export (database)', () => {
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

  /** The owner's data, and an account of another user. */
  async function fixture(tx: Tx) {
    const owner = await asSpecOwner(tx)

    // Another user's account, written as them, then back to the owner.
    const [other] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: 'autre@capi.test',
        name: 'Autre fictif',
      })
      .returning({ id: usersTable.id })
    await setOwner(tx, other.id)
    await tx
      .insert(accountsTable)
      .values({ name: 'Compte de quelqu’un d’autre', type: 'checking' })
    await setOwner(tx, owner)

    const [checking] = await tx
      .insert(accountsTable)
      .values({ name: 'Compte Courant Fictif', type: 'checking' })
      .returning()
    const [wallet] = await tx
      .insert(accountsTable)
      .values({
        name: 'Portefeuille fictif',
        type: 'crypto',
        cryptoSource: 'manual',
      })
      .returning()
    const [groceries] = await tx
      .insert(categoriesTable)
      .values({ slug: 'export_courses', name: 'Courses', kind: 'expense' })
      .returning()
    await tx.insert(transactionsTable).values(
      await bankRows(tx, [
        {
          accountId: checking.id,
          bookingDate: '2026-10-01',
          amountCents: -123456,
          balanceAfterCents: 98765,
          rawLabel: FORMULA,
          kind: 'expense',
          categoryId: groceries.id,
          dedupeHash: 'export-1',
        },
        {
          accountId: checking.id,
          bookingDate: '2026-10-02',
          amountCents: 5,
          balanceAfterCents: 98770,
          rawLabel: 'VIR FICTIF',
          kind: 'income',
          dedupeHash: 'export-2',
        },
        {
          accountId: checking.id,
          bookingDate: '2026-10-03',
          amountCents: -700,
          rawLabel: 'Noté à la main',
          kind: 'expense',
          manual: true,
          dedupeHash: 'export-3',
        },
      ]),
    )
    await tx.insert(budgetsTable).values({
      categoryId: groceries.id,
      effectiveFrom: '2026-10-01',
      monthlyTargetCents: 30000,
    })
    await tx.insert(cryptoHoldingsTable).values({
      accountId: wallet.id,
      assetId: 'bitcoin',
      symbol: 'BTC',
      name: 'Bitcoin',
      quantity: '0.123456789012345678',
    })
    return { tx, service: new DataExportService({ db: tx } as never) }
  }

  it('puts every private table in the archive', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const { fileName, zip } = await service.archive(NOW)
      expect(fileName).toBe('capi-2026-11-30.zip')
      const files = unzip(zip)

      const owned = await tx.execute<{ name: string }>(sql`
        select c.relname as name from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and exists (select 1 from pg_attribute a
                        where a.attrelid = c.oid and a.attname = 'user_id')
           and c.relforcerowsecurity
      `)
      expect(owned.length).toBeGreaterThan(30)
      for (const { name } of owned) {
        if (name in NOT_EXPORTED) continue
        expect(files.has(`tables/${name}.csv`), name).toBe(true)
      }
      for (const name of [
        'accounts',
        'transactions',
        'transaction_splits',
        'budgets',
        'envelopes',
        'envelope_movements',
        'receivables',
        'recurring_items',
        'crypto_holdings',
        'position_lines',
      ])
        expect(files.has(`tables/${name}.csv`), name).toBe(true)
      expect(files.has('LISEZMOI.txt')).toBe(true)
      expect(files.has('operations.csv')).toBe(true)
    })
  })

  it('writes exact amounts and quantities, and neutralises formulas', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      const transactions = files.get('tables/transactions.csv')!.toString()
      const [header] = transactions.split('\r\n')
      expect(header.split(';')).toEqual(
        expect.arrayContaining([
          'amount_eur',
          'bank_amount_eur',
          'booking_date',
        ]),
      )
      expect(header).not.toContain('user_id')
      expect(transactions).toContain(';-1234,56;')
      expect(transactions).toContain(';0,05;')
      expect(transactions).toContain(
        `"'=HYPERLINK(""https://exemple.test"";""Voir"")"`,
      )
      expect(transactions).not.toContain(`;${FORMULA}`)

      expect(files.get('tables/budgets.csv')!.toString()).toContain(';300,00;')
      expect(files.get('tables/crypto_holdings.csv')!.toString()).toContain(
        ';0.123456789012345678;',
      )

      const operations = files.get('operations.csv')!.toString()
      expect(operations).toContain('Compte Courant Fictif;-1234,56;')
      expect(operations).toContain(';Courses;')
    })
  })

  it('gives each bank account its bank rows in the standard import format', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      const statements = [...files.keys()].filter((f) =>
        f.startsWith('releves/'),
      )
      expect(statements).toEqual(['releves/compte-courant-fictif.csv'])
      expect(files.get(statements[0])!.toString().split('\r\n')).toEqual([
        '\uFEFFdate;amount;label;balance;value_date',
        `2026-10-01;-1234,56;"'${FORMULA.replaceAll('"', '""')}";987,65;`,
        '2026-10-02;0,05;VIR FICTIF;987,70;',
        '',
      ])
    })
  })

  it('never holds another user’s rows', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      for (const [name, content] of files)
        expect(content.toString(), name).not.toContain('quelqu’un d’autre')
      expect(await service.summary()).toEqual({
        accounts: 2,
        transactions: 3,
        budgets: 1,
        envelopes: 0,
        receivables: 0,
        investments: 1,
        since: '2026-10-01',
      })
    })
  })
  it('accounts for every table of the catalog (#758)', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      const read = new Set(extraFiles(NOW).flatMap((f) => f.tables))
      const tables = await tx.execute<{ name: string }>(sql`
        select c.relname as name from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
      `)
      for (const { name } of tables) {
        const covered =
          files.has(`tables/${name}.csv`) ||
          read.has(name) ||
          name in NOT_EXPORTED
        expect(covered, name).toBe(true)
      }
      // `securities` is global: only those the user's rows name are written.
      for (const name of Object.keys(NOT_EXPORTED))
        if (name !== 'securities')
          expect(files.has(`tables/${name}.csv`), name).toBe(false)
    })
  })

  it('holds the identity data and the user’s side of shared rows, no secret (#758)', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const [me] = await tx.execute<{ id: string }>(
        sql`select app_user_id()::text as id`,
      )
      await tx.insert(webauthnCredentialsTable).values({
        userId: me.id,
        credentialId: 'CREDENTIAL-ID-FICTIF',
        publicKey: 'PUBLIC-KEY-FICTIVE',
        counter: 0,
        deviceType: 'multiDevice',
        name: 'Clé fictive',
      })
      await tx.insert(refreshTokensTable).values({
        userId: me.id,
        familyId: crypto.randomUUID(),
        tokenHash: 'a'.repeat(64),
        expiresAt: new Date(NOW.getTime() + 86_400_000),
        authenticatedAt: new Date(NOW.getTime() - 3_600_000),
        device: 'Téléphone fictif',
        signInMethod: 'passkey',
      })
      await tx.insert(personalAccessTokensTable).values({
        userId: me.id,
        name: 'Script fictif',
        tokenHash: 'b'.repeat(64),
        tokenPrefix: 'fin_pat_bbbb',
        scope: 'read',
      })

      // A link with Sam, a claim Sam contests, a shared budget.
      const [sam] = await tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: 'sam@capi.test',
          name: 'Sam Fictif',
        })
        .returning({ id: usersTable.id })
      const [samContact] = await tx
        .insert(contactsTable)
        .values({ name: 'Sam' })
        .returning()
      const [link] = await tx
        .insert(contactLinksTable)
        .values({ fromContactId: samContact.id, toEmail: 'sam@capi.test' })
        .returning()
      await setOwner(tx, sam.id)
      const [alexContact] = await tx
        .insert(contactsTable)
        .values({ name: 'Contact privé de Sam' })
        .returning()
      await tx
        .update(contactLinksTable)
        .set({ toUserId: sam.id, toContactId: alexContact.id, acceptedAt: NOW })
        .where(eq(contactLinksTable.id, link.id))
      await setOwner(tx, me.id)
      const [budget] = await tx
        .insert(sharedBudgetsTable)
        .values({ firstContactId: samContact.id, secondUserId: sam.id })
        .returning()
      const [line] = await tx
        .insert(sharedBudgetLinesTable)
        .values({ budgetId: budget.id, name: 'Courses', position: 0 })
        .returning()
      const [myMonth] = await tx
        .insert(sharedBudgetMonthsTable)
        .values({
          budgetId: budget.id,
          month: '2026-11-01',
          status: 'complete',
        })
        .returning()
      await tx.insert(sharedBudgetSpendingTable).values({
        budgetId: budget.id,
        monthId: myMonth.id,
        lineId: line.id,
        bookedOn: '2026-11-03',
        amountCents: 4210,
        label: 'Marché fictif',
      })
      await setOwner(tx, sam.id)
      await tx
        .update(sharedBudgetsTable)
        .set({ secondContactId: alexContact.id, joinedAt: NOW })
        .where(eq(sharedBudgetsTable.id, budget.id))
      const [samMonth] = await tx
        .insert(sharedBudgetMonthsTable)
        .values({
          budgetId: budget.id,
          month: '2026-11-01',
          status: 'complete',
        })
        .returning()
      await tx.insert(sharedBudgetSpendingTable).values({
        budgetId: budget.id,
        monthId: samMonth.id,
        lineId: line.id,
        bookedOn: '2026-11-04',
        amountCents: 999,
        label: 'Dépense de Sam',
      })
      await setOwner(tx, me.id)
      const [claim] = await tx
        .insert(sharedClaimsTable)
        .values({
          linkId: link.id,
          toUserId: sam.id,
          title: 'Restaurant fictif',
          bookedOn: '2026-11-21',
          amountCents: 2202,
        })
        .returning()
      await setOwner(tx, sam.id)
      await tx
        .update(sharedClaimsTable)
        .set({ state: 'disputed', disputeNote: 'Pas moi' })
        .where(eq(sharedClaimsTable.id, claim.id))
      await setOwner(tx, me.id)

      // As the API's role: row-level security on, as in production.
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const files = unzip((await service.archive(NOW)).zip)
      const all = [...files.values()].map((f) => f.toString()).join('\n')
      for (const secret of [
        'CREDENTIAL-ID-FICTIF',
        'PUBLIC-KEY-FICTIVE',
        'a'.repeat(64),
        'b'.repeat(64),
        'fin_pat_bbbb',
        'Dépense de Sam',
        alexContact.id,
        samMonth.id,
        'enc:v1:',
        'password_hash',
      ])
        expect(all, secret).not.toContain(secret)

      const profile = files.get('compte/profil.csv')!.toString()
      expect(profile).toContain('spec-owner@capi.test')
      expect(files.get('compte/cles-d-acces.csv')!.toString()).toContain(
        'Clé fictive',
      )
      expect(files.get('compte/sessions.csv')!.toString()).toContain(
        'Téléphone fictif;passkey;',
      )
      expect(files.get('compte/jetons-d-acces.csv')!.toString()).toContain(
        'Script fictif;read;',
      )
      expect(files.get('compte/claude.csv')!.toString()).toBe(
        '\uFEFFclient_name;scope;resource;created_at;expires_at;last_used_at;revoked_at\r\n',
      )

      const links = files.get('tables/contact_links.csv')!.toString()
      expect(links).toContain(`;from;${samContact.id};sam@capi.test;`)
      const claims = files.get('tables/shared_claims.csv')!.toString()
      expect(claims).toContain(
        ';Restaurant fictif;2026-11-21;22,02;disputed;Pas moi;0,00;0,00',
      )
      expect(claims.split('\r\n')[0]).toContain('my_repaid_eur')
      expect(files.get('tables/shared_budgets.csv')!.toString()).toContain(
        `;first;${samContact.id};`,
      )
      expect(files.get('tables/shared_budget_lines.csv')!.toString()).toContain(
        ';Courses;',
      )
      expect(
        files.get('tables/shared_budget_spending.csv')!.toString(),
      ).toContain(';2026-11-03;42,10;Marché fictif')
    })
  })
})
