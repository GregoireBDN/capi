import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addDays } from '#/common/calendar'
import type * as schema from '#/database/schema'
import { ContactChargesService, LinkedService } from '#/owed'

/** « Quelqu’un a payé pour moi », as `ContactChargesService.create` takes it. */
type DebtDto = Parameters<ContactChargesService['create']>[0]

/**
 * What Sam paid for the owner: a concert for three once, and the gym he
 * pays every month, half of it the owner's (#1027), noted from the 5th of
 * last month. Synthetic names and amounts only.
 */
export async function seedPaidBySam(
  db: PostgresJsDatabase<typeof schema>,
  owed: { createDebt(dto: DebtDto): Promise<unknown> },
  ids: { leisureCategoryId: string; dataUntil: string },
) {
  await owed.createDebt({
    contactName: 'Sam',
    billCents: 9_000,
    partCents: 3_000,
    categoryId: ids.leisureCategoryId,
    bookingDate: addDays(ids.dataUntil, -3),
    label: 'Concert',
    note: 'Billets pris par Sam',
  })
  const database = { db } as never
  const lastMonth = `${addDays(`${ids.dataUntil.slice(0, 7)}-01`, -1).slice(0, 7)}-05`
  await new ContactChargesService(database, new LinkedService(database)).create(
    {
      contactName: 'Sam',
      billCents: 3_000,
      partCents: 1_500,
      categoryId: ids.leisureCategoryId,
      bookingDate: lastMonth,
      label: 'Salle de sport',
    },
  )
}
