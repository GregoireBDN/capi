import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { env } from '#/config/env'
import { APP_ROLE, DEPLOY_APPLICATION_NAME, ensureAppRole } from './app-role'
import { seedOwnerExtras } from './demo/demo-gift-card'
import { assertDemoTarget, DemoTargetError } from './demo/guard'
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL,
  DEMO_FRIEND,
  DEMO_INVITATION,
  DEMO_PASSWORD,
  generateDemoData,
  hasExistingData,
  seedDemoLink,
  seedDemoPeople,
  seedDemoSharedBudget,
  wipeAllData,
} from './demo/demo-data'
import { DEMO_SHARED_LINK } from './demo/demo-constants'
import * as schema from './schema'

const USAGE = `Seeds a throwaway database with a test account and synthetic data.

  pnpm db:demo [--reset | --if-empty]

  --reset      empty every table of the database first (all its data is lost)
  --if-empty   seed only an empty database; one that already has data is
               kept as it is and the command succeeds (staging deploys)

Refuses the "finances" database, and NODE_ENV=production except on the
staging database named by DEMO_STAGING_DATABASE (#421). Run the migrations
first (pnpm db:migrate with the same DATABASE_URL).`

/**
 * Demo seed for local manual testing (#219):
 *
 *     createdb finances_demo
 *     DATABASE_URL=postgres://user:password@localhost:5432/finances_demo pnpm db:migrate
 *     DATABASE_URL=postgres://user:password@localhost:5432/finances_demo pnpm db:demo --reset
 *
 * `node dist/database/seed-demo.js` where `tsx` is missing. Prints counts
 * and the test credentials only.
 */
async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== '--')
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE)
    return
  }
  const unknown = args.filter(
    (arg) => arg !== '--reset' && arg !== '--if-empty',
  )
  if (unknown.length > 0) {
    console.error(`Unknown option: ${unknown.join(' ')}\n\n${USAGE}`)
    process.exitCode = 2
    return
  }
  const reset = args.includes('--reset')
  const ifEmpty = args.includes('--if-empty')
  if (reset && ifEmpty) {
    console.error(`--reset and --if-empty exclude each other.\n\n${USAGE}`)
    process.exitCode = 2
    return
  }
  // The owner role (#557): it wipes and fills every user's rows.
  const url = env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL
  const databaseName = assertDemoTarget(
    url,
    process.env.NODE_ENV,
    process.env.DEMO_STAGING_DATABASE || undefined,
  )

  const client = postgres(url, {
    max: 1,
    onnotice: () => {},
    connection: { application_name: DEPLOY_APPLICATION_NAME },
  })
  try {
    // The role the demo writes as below (a database migrated by
    // `drizzle-kit` alone has no grants yet); idempotent.
    await ensureAppRole(client)
    const db = drizzle(client, { schema })
    const result = await db.transaction(async (tx) => {
      if (reset) {
        await wipeAllData(tx)
      } else if (await hasExistingData(tx)) {
        return null
      }
      // As the API reads (#557): the demo's own services see one user's
      // rows at a time, as they would in a request.
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const main = await generateDemoData(tx)
      // A second user (#559): staging shows that neither sees the other.
      await generateDemoData(tx, { user: DEMO_FRIEND })
      // A pending invitation (#546) from the admin account (#704):
      // previews send no email. And invented testers (#1683).
      const [admin] = await tx
        .select({ id: schema.usersTable.id })
        .from(schema.usersTable)
        .where(eq(schema.usersTable.email, DEMO_ADMIN_EMAIL))
      await seedDemoPeople(tx, admin.id)
      const [owner] = await tx
        .select({ id: schema.usersTable.id })
        .from(schema.usersTable)
        .where(eq(schema.usersTable.email, DEMO_EMAIL))
      // The owner's « Alex » linked to the friend's account (#561).
      const [friend] = await tx
        .select({ id: schema.usersTable.id })
        .from(schema.usersTable)
        .where(eq(schema.usersTable.email, DEMO_FRIEND.email))
      await seedDemoLink(tx, owner.id, friend.id)
      // A budget the two share (#562), the journal (#1058), a gift card (#941).
      await seedDemoSharedBudget(tx, owner.id, friend.id)
      return seedOwnerExtras(tx, owner.id).then(() => main)
    })
    if (!result && ifEmpty) {
      console.log(
        `"${databaseName}" already has data: kept as it is (--reset to start over).`,
      )
      return
    }
    if (!result) {
      console.error(
        `"${databaseName}" already has data. Re-run with --reset to wipe it and seed the demo data.`,
      )
      process.exitCode = 1
      return
    }
    const c = result.counts
    console.log(
      `Demo data seeded into "${databaseName}" (bank data until ${result.dataUntil}):`,
    )
    console.log(
      `  ${c.accounts} accounts, ${c.transactions} transactions (${c.manualTransactions} manual, ${c.reviewQueue} to review, ${c.splits} split, ${c.linkedTransferPairs} transfers linked), ${c.imports} imports`,
    )
    console.log(
      `  ${c.snapshots} value snapshots, ${c.cryptoHoldings} crypto holdings, ${c.positionStatements} position statements, ${c.dividends} dividends, ${c.rules} rules, ${c.budgets} budget lines, ${c.envelopes} envelopes, ${c.recurringItems} recurring items`,
    )
    console.log(
      `\nSign in with:\n  email:    ${DEMO_EMAIL} (or ${DEMO_FRIEND.email}, a second user with data of their own;
            ${DEMO_ADMIN_EMAIL}, the admin account, no data)\n  password: ${DEMO_PASSWORD}\n\nInvited friend's sign-up page: /inscription#code=${DEMO_INVITATION.code}\nA link to share: /inscription#code=${DEMO_SHARED_LINK.code}`,
    )
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  if (err instanceof DemoTargetError) {
    console.error(err.message)
    process.exit(1)
  }
  console.error(err)
  process.exit(1)
})
