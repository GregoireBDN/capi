import { Injectable } from '@nestjs/common'
import { type RecurringItemDto, RecurringService } from '#/recurring'
import { readName } from '../reading/names'
import type { Asked } from './answer'

type Direction = RecurringItemDto['direction']

/** What comes back, still followed: the bills, and the money received. */
@Injectable()
export class ComingBack {
  constructor(private readonly recurring: RecurringService) {}

  async items(
    today: string,
    /** Null: both ways. */
    direction: Direction | null,
  ): Promise<RecurringItemDto[]> {
    const items = await this.recurring.list('confirmed', today)
    return items.filter(
      ({ direction: way, active, ended }) =>
        (direction === null || way === direction) && active && !ended,
    )
  }

  /** Those a question names that have a day to come, the soonest first. */
  async expected(
    asked: Asked,
    direction: Direction | null,
  ): Promise<Expected[]> {
    const { one, several = [] } = namedAmong(
      asked,
      await this.items(asked.today, direction),
    )
    return (one ? [one] : several)
      .flatMap((item) => {
        const on = item.nextExpectedDate
        return on ? [{ item, on }] : []
      })
      .sort((a, b) => a.on.localeCompare(b.on))
  }
}

/** One of them and the day it is expected. */
export interface Expected {
  readonly item: RecurringItemDto
  readonly on: string
}

/** « Apple 2,99 € »: nobody says its price. */
const withoutPrice = (item: RecurringItemDto) => ({
  ...item,
  also: [item.name.replace(/ \d+(?:,\d+)?\s*€$/u, '')],
})

/** « Netflix » by its name, « mon forfait mobile » by its category. */
export function namedAmong(
  { question, details }: Asked,
  items: readonly RecurringItemDto[],
): { one?: RecurringItemDto; several?: RecurringItemDto[] } {
  const named =
    items.find(({ name }) => name === details.sought) ??
    readName(question, items.map(withoutPrice))
  if (named) return { one: items.find(({ id }) => id === named.id) }
  const filed = items.filter(
    ({ categoryId }) =>
      categoryId !== null && categoryId === details.categoryId,
  )
  if (filed.length === 0) return {}
  return filed.length === 1 ? { one: filed[0] } : { several: filed }
}
