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

/** What `seedDinner` uses of `OwedService` (its file is past the facade). */
interface DinnerOwed {
  createShares(dto: {
    transactionId: string
    shares: { contactName: string; amountCents: number }[]
  }): Promise<unknown>
  receivablesOf(
    transactionIds: string[],
  ): Promise<{ id: string; contactId: string; contactName: string }[]>
  updateContact(id: string, dto: { matchLabels: string[] }): Promise<unknown>
  linkRepayment(dto: {
    transactionId?: string
    paidOn?: string
    note?: string
    items: { receivableId: string; amountCents: number }[]
  }): Promise<unknown>
  forgive(
    id: string,
    dto: { amountCents: number; note: string },
  ): Promise<unknown>
}

/** The minimal shape of a row `seedDinner` looks up by its label. */
type LabelledRow = { id: string; bookingDate: string }

/**
 * Last month's dinner with Alex and Sam (#359): Alex paid his share back by
 * transfer, Sam gave 10 € in cash, 10 € let go, 10 € still owed (#437).
 */
export async function seedDinner(
  owed: DinnerOwed,
  byLabel: (pattern: string) => Promise<LabelledRow[]>,
) {
  const [dinner] = await byLabel('PIZZERIA NAPOLI')
  const [fromAlex] = await byLabel('ALEX DUPONT')
  if (dinner) {
    await owed.createShares({
      transactionId: dinner.id,
      shares: [
        { contactName: 'Alex', amountCents: 3_000 },
        { contactName: 'Sam', amountCents: 3_000 },
      ],
    })
    const shares = await owed.receivablesOf([dinner.id])
    const alex = shares.find((s) => s.contactName === 'Alex')!
    const sam = shares.find((s) => s.contactName === 'Sam')!
    await owed.updateContact(alex.contactId, { matchLabels: ['ALEX DUPONT'] })
    if (fromAlex) {
      await owed.linkRepayment({
        transactionId: fromAlex.id,
        items: [{ receivableId: alex.id, amountCents: 3_000 }],
      })
    }
    // Sam gave 10 € in cash; 10 € let go, 10 € still owed (#437).
    await owed.linkRepayment({
      paidOn: dinner.bookingDate,
      note: 'En espèces',
      items: [{ receivableId: sam.id, amountCents: 1_000 }],
    })
    await owed.forgive(sam.id, {
      amountCents: 1_000,
      note: 'Pour son anniversaire',
    })
  }
}
