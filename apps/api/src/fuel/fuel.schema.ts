import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { categoriesTable } from '#/categories/categories.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { FUEL_DRIVERS, FUEL_SHARE_MODES } from '#/database/schema/domain-enums'
import { userText } from '#/database/schema/encrypted'
import { contactsTable } from '#/owed/contacts.schema'
import { transactionsTable } from '#/transactions/transactions.schema'

/** Longest name of a car. */
export const CAR_NAME_MAX = 60
/** Most km of one trip noted by hand. */
export const TRIP_KM_MAX = 5000
/** Longest name of a habitual trip. */
export const HABIT_NAME_MAX = 60
/** Most times a month a habitual trip is made. */
export const HABIT_TIMES_MAX = 200
/** Dearest cost per km, in tenths of a cent (10 €/km). */
export const COST_PER_KM_MAX = 10_000
/** Dearest wear per km, in tenths of a cent (10 €/km), #1125. */
export const WEAR_PER_KM_MAX = 10_000
/** Dearest toll of one trip, in cents (1 000 €), #1125. */
export const TOLL_CENTS_MAX = 100_000
/** Highest odometer reading, in km (#965). */
export const ODOMETER_KM_MAX = 9_999_999

export const fuelShareModeEnum = pgEnum('fuel_share_mode', FUEL_SHARE_MODES)
export const fuelDriverEnum = pgEnum('fuel_driver', FUEL_DRIVERS)

/**
 * Fuel shared with a contact (#963, epic #962): the owner's expenses in
 * the chosen categories (`fuel_share_categories`) are the pot's fills; at
 * each month end the month's split becomes « Dépenses partagées »
 * (`fuel_months`). One per contact. Changing its mode changes the months
 * not written yet only: a written month is never computed again.
 */
export const fuelSharesTable = pgTable(
  'fuel_shares',
  {
    ...coreColumns,
    userId: ownerColumn(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contactsTable.id, { onDelete: 'restrict' }),
    mode: fuelShareModeEnum('mode').notNull().default('half'),
    /** `percent` only: the contact's share in basis points (4000 = 40 %). */
    contactBps: integer('contact_bps'),
    /** The first month split (a month's first day). */
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    /**
     * « Essence » as the bank label and merchant of the debt a month end
     * may write (`own_car`), under the user's key for those columns of
     * `transactions`: the month-end job runs without the key (#839, as
     * `contact_charges.expected_raw_label`). Null while labels are clear.
     */
    debtRawLabel: text('debt_raw_label'),
    debtMerchant: text('debt_merchant'),
    /**
     * « Vérifier au compteur » (#965, `per_km` only): the km a car's
     * odometer shows over a month but nobody declared are split half and
     * half. Off: the declared km alone.
     */
    odometerCheck: boolean('odometer_check').notNull().default(false),
  },
  (t) => [
    unique('fuel_shares_contact_unique').on(t.userId, t.contactId),
    check(
      'fuel_shares_percent_set',
      sql`(${t.mode} = 'percent') = (${t.contactBps} is not null)`,
    ),
    check(
      'fuel_shares_percent_range',
      sql`${t.contactBps} is null or (${t.contactBps} >= 0 and ${t.contactBps} <= 10000)`,
    ),
    check(
      'fuel_shares_starts_on_month',
      sql`extract(day from ${t.startsOn}) = 1`,
    ),
  ],
)

/** The expense categories whose expenses fill a fuel share's pot. */
export const fuelShareCategoriesTable = pgTable(
  'fuel_share_categories',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categoriesTable.id, { onDelete: 'cascade' }),
  },
  (t) => [
    // A fill feeds one pot: a category belongs to one fuel share at most.
    unique('fuel_share_categories_category_unique').on(t.userId, t.categoryId),
    index().on(t.shareId),
  ],
)

/** A car of a fuel share, driven most of the time by one of the two. */
export const carsTable = pgTable(
  'cars',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    /** Under the user's key. */
    name: userText('cars', 'name', { maxLength: CAR_NAME_MAX }).notNull(),
    /** Who usually drives it: in `own_car`, its fills are theirs. */
    driver: fuelDriverEnum('driver').notNull(),
    /**
     * What a km costs in fuel, in tenths of a cent (90 = 9 cts/km): the
     * price of a trip in the other's car. Null until typed.
     */
    costPerKm: integer('cost_per_km'),
    /**
     * What a km wears the car (tyres, servicing), in tenths of a cent,
     * typed (#1125): added to its cost in the « Au km » weight. Null: none.
     */
    wearPerKm: integer('wear_per_km'),
  },
  (t) => [
    index().on(t.shareId),
    check(
      'cars_cost_per_km_range',
      sql`${t.costPerKm} is null or (${t.costPerKm} > 0 and ${t.costPerKm} <= ${sql.raw(String(COST_PER_KM_MAX))})`,
    ),
    check(
      'cars_wear_per_km_range',
      sql`${t.wearPerKm} is null or (${t.wearPerKm} >= 0 and ${t.wearPerKm} <= ${sql.raw(String(WEAR_PER_KM_MAX))})`,
    ),
  ],
)

/** « Voiture » in the editor: the car of a fill, picked by the owner. */
export const fuelFillCarsTable = pgTable(
  'fuel_fill_cars',
  {
    ...coreColumns,
    userId: ownerColumn(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactionsTable.id, { onDelete: 'cascade' }),
    carId: uuid('car_id')
      .notNull()
      .references(() => carsTable.id, { onDelete: 'cascade' }),
  },
  (t) => [
    unique('fuel_fill_cars_transaction_unique').on(t.userId, t.transactionId),
    index().on(t.carId),
  ],
)

/**
 * « J’ai pris l’autre voiture » (`own_car`): one trip in the car the other
 * usually drives; its km at the car's cost move to the borrower.
 */
export const fuelTripsTable = pgTable(
  'fuel_trips',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    carId: uuid('car_id')
      .notNull()
      .references(() => carsTable.id, { onDelete: 'cascade' }),
    tripOn: date('trip_on', { mode: 'string' }).notNull(),
    km: integer('km').notNull(),
  },
  (t) => [
    index().on(t.shareId),
    index().on(t.carId),
    check(
      'fuel_trips_km_range',
      sql`${t.km} > 0 and ${t.km} <= ${sql.raw(String(TRIP_KM_MAX))}`,
    ),
  ],
)

/**
 * A month end written (Europe/Paris): what the pot held and what the
 * contact owes for it (negative: what the owner owes them), as receivables
 * of origin `fuel`. Written once, never computed again.
 */
export const fuelMonthsTable = pgTable(
  'fuel_months',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    /** The month's first day. */
    month: date('month', { mode: 'string' }).notNull(),
    mode: fuelShareModeEnum('mode').notNull(),
    /** « Vérifier au compteur » was on when it was written (#965). */
    odometerCheck: boolean('odometer_check').notNull().default(false),
    potCents: bigint('pot_cents', { mode: 'number' }).notNull(),
    /** Positive: the contact owes it; negative: the owner owes it. */
    contactCents: bigint('contact_cents', { mode: 'number' }).notNull(),
  },
  (t) => [
    unique('fuel_months_month_unique').on(t.userId, t.shareId, t.month),
    check('fuel_months_pot_positive', sql`${t.potCents} >= 0`),
    check('fuel_months_first_day', sql`extract(day from ${t.month}) = 1`),
  ],
)

/**
 * A habitual trip (#964, `per_km`): declared once, made `timesPerMonth`
 * times a month by one of the two, in its usual car. Only the month's
 * exceptions are noted (`fuel_trip_extras`, `fuel_away_months`).
 */
export const fuelHabitsTable = pgTable(
  'fuel_habits',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    /** Under the user's key (« Boulot », « Week-end chez ses parents »). */
    name: userText('fuel_habits', 'name', {
      maxLength: HABIT_NAME_MAX,
    }).notNull(),
    /** Who makes it. */
    driver: fuelDriverEnum('driver').notNull(),
    /** The car it is made in, a car of the same share. */
    carId: uuid('car_id')
      .notNull()
      .references(() => carsTable.id, { onDelete: 'cascade' }),
    /** km of one trip (there and back counts as one when typed so). */
    km: integer('km').notNull(),
    timesPerMonth: integer('times_per_month').notNull(),
    /**
     * The toll of one trip, in cents, typed (#1125): added to its maker's
     * « Au km » weight each time it is made. Null: none.
     */
    tollCents: integer('toll_cents'),
  },
  (t) => [
    index().on(t.shareId),
    index().on(t.carId),
    check(
      'fuel_habits_km_range',
      sql`${t.km} > 0 and ${t.km} <= ${sql.raw(String(TRIP_KM_MAX))}`,
    ),
    check(
      'fuel_habits_times_range',
      sql`${t.timesPerMonth} >= 0 and ${t.timesPerMonth} <= ${sql.raw(String(HABIT_TIMES_MAX))}`,
    ),
    check(
      'fuel_habits_toll_range',
      sql`${t.tollCents} is null or (${t.tollCents} >= 0 and ${t.tollCents} <= ${sql.raw(String(TOLL_CENTS_MAX))})`,
    ),
  ],
)

/**
 * « + trajet » (#964): a habitual trip made once more in a month, in its
 * car or (`carId`) the other one.
 */
export const fuelTripExtrasTable = pgTable(
  'fuel_trip_extras',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    habitId: uuid('habit_id')
      .notNull()
      .references(() => fuelHabitsTable.id, { onDelete: 'cascade' }),
    /** The month's first day. */
    month: date('month', { mode: 'string' }).notNull(),
    /** Another car than the habit's; null: the habit's own. */
    carId: uuid('car_id').references(() => carsTable.id, {
      onDelete: 'cascade',
    }),
  },
  (t) => [
    index().on(t.shareId, t.month),
    index().on(t.habitId),
    index().on(t.carId),
    check('fuel_trip_extras_first_day', sql`extract(day from ${t.month}) = 1`),
  ],
)

/**
 * « Pas de voiture ce mois » (#964): one of the two made none of their
 * habitual trips that month.
 */
export const fuelAwayMonthsTable = pgTable(
  'fuel_away_months',
  {
    ...coreColumns,
    userId: ownerColumn(),
    shareId: uuid('share_id')
      .notNull()
      .references(() => fuelSharesTable.id, { onDelete: 'cascade' }),
    /** The month's first day. */
    month: date('month', { mode: 'string' }).notNull(),
    driver: fuelDriverEnum('driver').notNull(),
  },
  (t) => [
    unique('fuel_away_months_unique').on(
      t.userId,
      t.shareId,
      t.month,
      t.driver,
    ),
    check('fuel_away_months_first_day', sql`extract(day from ${t.month}) = 1`),
  ],
)

/**
 * « Compteur » (#965): the odometer read at a fill, typed in the editor,
 * never asked. One per fill; its date is the fill's (set by the database).
 * A car's readings never go down with time (database rule).
 */
export const fuelOdometerReadingsTable = pgTable(
  'fuel_odometer_readings',
  {
    ...coreColumns,
    userId: ownerColumn(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactionsTable.id, { onDelete: 'cascade' }),
    carId: uuid('car_id')
      .notNull()
      .references(() => carsTable.id, { onDelete: 'cascade' }),
    /** The fill's booking date, copied by the database. */
    readOn: date('read_on', { mode: 'string' }).notNull(),
    km: integer('km').notNull(),
  },
  (t) => [
    unique('fuel_odometer_readings_transaction_unique').on(
      t.userId,
      t.transactionId,
    ),
    index().on(t.carId, t.readOn),
    check(
      'fuel_odometer_readings_km_range',
      sql`${t.km} >= 0 and ${t.km} <= ${sql.raw(String(ODOMETER_KM_MAX))}`,
    ),
  ],
)

export type SelectFuelShare = typeof fuelSharesTable.$inferSelect
export type SelectCar = typeof carsTable.$inferSelect
