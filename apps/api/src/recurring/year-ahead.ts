import { yearAhead } from '@capi/shared/year-ahead'
import type { RecurringItemDto } from './dto/recurring.dto'
import type { YearAheadDto } from './dto/year-ahead.dto'

/**
 * « L'année qui vient » (#1250) as the API hands it to the MCP server
 * (#1571): the shared rule's answer, each charge reduced to what a reader
 * needs. No rule of its own. Pure: no I/O, no logging (amounts are private).
 */
export function yearAheadOf(
  items: readonly RecurringItemDto[],
  today: string,
): YearAheadDto {
  const year = yearAhead(items, today)
  return {
    months: year.months.map((month) => ({
      month: month.month,
      totalCents: month.totalCents,
      charges: month.charges.map(({ item, date, amountCents }) => ({
        itemId: item.id,
        name: item.name,
        date,
        amountCents,
        termMonths: item.termMonths ?? 0,
        accountName: item.accountName,
      })),
    })),
    totalCents: year.totalCents,
    restOfMonthCents: year.restOfMonthCents,
  }
}
