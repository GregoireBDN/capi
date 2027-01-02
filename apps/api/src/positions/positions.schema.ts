import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  bigint,
  char,
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { coreColumns } from '#/database/schema/core.schema'
import {
  POSITION_STATEMENT_SOURCES,
  SECURITY_PRICE_SOURCES,
} from '#/database/schema/domain-enums'

export const securityPriceSourceEnum = pgEnum(
  'security_price_source',
  SECURITY_PRICE_SOURCES,
)
export const positionStatementSourceEnum = pgEnum(
  'position_statement_source',
  POSITION_STATEMENT_SOURCES,
)

/**
 * A security known by its ISIN (ADR 0006): public reference data shared by
 * every account, no amount of the owner's in it. The ISIN's format and check
 * digit are checked by `isin_is_valid` (migration 0046). The API only reads
 * it (#821): a new ISIN is added through `security_for_isin()`, and its name
 * is the first one given; each user's own name is in `security_labels`.
 */
export const securitiesTable = pgTable(
  'securities',
  {
    ...coreColumns,
    isin: char('isin', { length: 12 }).notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    /** Display only: the ticker and the market (MIC) it is quoted on. */
    ticker: varchar('ticker', { length: 20 }),
    exchange: varchar('exchange', { length: 10 }),
  },
  (t) => [
    unique('securities_isin_unique').on(t.isin),
    check('securities_isin_valid', sql`isin_is_valid(${t.isin})`),
    check('securities_name_not_blank', sql`btrim(${t.name}) <> ''`),
  ],
)

/**
 * One EUR price per user, security and day, exact (`numeric(38, 12)`): the
 * prices a user types or reads on their statements value their own lines
 * only (#821). The latest day is the current price; the earlier ones value
 * the account's past days. A write never replaces a stronger source of the
 * same day (manual > statement > provider).
 */
export const securityPricesTable = pgTable(
  'security_prices',
  {
    ...coreColumns,
    userId: ownerColumn(),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securitiesTable.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    priceEur: numeric('price_eur', { precision: 38, scale: 12 }).notNull(),
    source: securityPriceSourceEnum('source').notNull(),
  },
  (t) => [
    unique('security_prices_user_security_day_unique').on(
      t.userId,
      t.securityId,
      t.day,
    ),
    check('security_prices_positive', sql`${t.priceEur} > 0`),
  ],
)

/**
 * The name a user gives a security (#821, #822): shown on their own lines
 * and dividends only, and the list of securities they know. The shared
 * `securities.name` is the first name ever given, never changed by a user.
 */
export const securityLabelsTable = pgTable(
  'security_labels',
  {
    ...coreColumns,
    userId: ownerColumn(),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securitiesTable.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
  },
  (t) => [
    unique('security_labels_user_security_unique').on(t.userId, t.securityId),
    index().on(t.securityId),
    check('security_labels_name_not_blank', sql`btrim(${t.name}) <> ''`),
  ],
)

/**
 * What an account held on a day, as a whole (ADR 0006): its lines and its
 * cash. The account holds, on a day, the lines of its latest statement on or
 * before it; a line missing from a statement was sold.
 */
export const positionStatementsTable = pgTable(
  'position_statements',
  {
    ...coreColumns,
    userId: ownerColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
    asOf: date('as_of', { mode: 'string' }).notNull(),
    /** « Liquidités »: money on the account not invested in a security. */
    cashCents: bigint('cash_cents', { mode: 'number' }).notNull().default(0),
    source: positionStatementSourceEnum('source').notNull(),
  },
  (t) => [
    unique('position_statements_account_day_unique').on(t.accountId, t.asOf),
    check('position_statements_cash_non_negative', sql`${t.cashCents} >= 0`),
  ],
)

/** One security of a statement: its quantity and its PRU, exact. */
export const positionLinesTable = pgTable(
  'position_lines',
  {
    ...coreColumns,
    userId: ownerColumn(),
    statementId: uuid('statement_id')
      .notNull()
      .references(() => positionStatementsTable.id, { onDelete: 'cascade' }),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securitiesTable.id, { onDelete: 'restrict' }),
    quantity: numeric('quantity', { precision: 38, scale: 18 }).notNull(),
    /** The PRU (average cost per unit) as the statement prints it. */
    unitCostEur: numeric('unit_cost_eur', { precision: 38, scale: 12 }),
  },
  (t) => [
    unique('position_lines_statement_security_unique').on(
      t.statementId,
      t.securityId,
    ),
    index().on(t.securityId),
    check('position_lines_quantity_positive', sql`${t.quantity} > 0`),
    check(
      'position_lines_unit_cost_non_negative',
      sql`${t.unitCostEur} IS NULL OR ${t.unitCostEur} >= 0`,
    ),
  ],
)

export type SelectSecurity = typeof securitiesTable.$inferSelect

/**
 * A dividend a security pays each of its holders (#1658), as the prices'
 * source announces it (ADR 0016): an amount per share before tax, in its own
 * currency. Written by the job for the one user the source serves, so the
 * user's own, like a price. It counts nowhere: it is what a dividend is
 * proposed from.
 */
export const announcedDividendsTable = pgTable(
  'announced_dividends',
  {
    ...coreColumns,
    userId: ownerColumn(),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securitiesTable.id, { onDelete: 'cascade' }),
    /** Held the day before, it is paid: the ex-dividend day. */
    exDay: date('ex_day', { mode: 'string' }).notNull(),
    /** The ex-dividend day when the source does not say. */
    paidOn: date('paid_on', { mode: 'string' }).notNull(),
    amountPerShare: numeric('amount_per_share', {
      precision: 38,
      scale: 12,
    }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
  },
  (t) => [
    unique('announced_dividends_user_security_day_unique').on(
      t.userId,
      t.securityId,
      t.exDay,
    ),
    // What the composite foreign keys point at (ADR 0009).
    unique('announced_dividends_id_user_id_unique').on(t.id, t.userId),
    index().on(t.securityId),
    check('announced_dividends_amount_positive', sql`${t.amountPerShare} > 0`),
    check('announced_dividends_days', sql`${t.paidOn} >= ${t.exDay}`),
    check('announced_dividends_currency', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
)

/**
 * A dividend a PEA or a compte-titres received (#414, #1658), typed by the
 * owner from the broker's notice or confirmed from a proposal: information
 * only, shown on the account's page. It changes neither the account's value
 * (the cash it brought is in the statements) nor what was invested. Only on
 * an account that holds titles (`dividends_account_type` trigger, migrations
 * 0048 and 0156).
 */
export const dividendsTable = pgTable(
  'dividends',
  {
    ...coreColumns,
    userId: ownerColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
    paidOn: date('paid_on', { mode: 'string' }).notNull(),
    /** Net amount received, in cents. */
    amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
    /** The security that paid it, when the owner says which. */
    securityId: uuid('security_id').references(() => securitiesTable.id, {
      onDelete: 'set null',
    }),
    /** The proposal it confirms (#1658): received once per account. */
    announcedId: uuid('announced_id').references(
      () => announcedDividendsTable.id,
      { onDelete: 'set null' },
    ),
  },
  (t) => [
    index().on(t.accountId, t.paidOn),
    index().on(t.securityId),
    index().on(t.announcedId),
    unique('dividends_announced_once').on(t.userId, t.accountId, t.announcedId),
    check('dividends_amount_positive', sql`${t.amountCents} > 0`),
  ],
)

/** « Pas reçu » (#1658): a dividend never proposed again on this account. */
export const dividendRefusalsTable = pgTable(
  'dividend_refusals',
  {
    ...coreColumns,
    userId: ownerColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
    announcedId: uuid('announced_id')
      .notNull()
      .references(() => announcedDividendsTable.id, { onDelete: 'cascade' }),
  },
  (t) => [
    unique('dividend_refusals_once').on(t.userId, t.accountId, t.announcedId),
    index().on(t.announcedId),
  ],
)
