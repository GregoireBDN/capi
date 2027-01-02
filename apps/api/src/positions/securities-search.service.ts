import { Inject, Injectable } from '@nestjs/common'
import { inArray } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import { securitiesTable } from '#/database/schema'
import {
  type CatalogueEntry,
  kindOf,
  matchesSecurity,
  searchCatalogue,
} from './catalogue/catalogue'
import type {
  FoundSecuritiesDto,
  FoundSecurityDto,
} from './dto/securities-search.dto'
import { loadPrices, namedSecurities } from './positions.repository'
import { priceOn } from './valuation'

/** What one page holds: five screens of a phone. */
export const FOUND_PAGE = 40

/**
 * Finds a share or a fund by its name (#1955): the ones the user named
 * before, then Capi's own list. Nothing is asked outside, and what is typed
 * is never logged.
 */
@Injectable()
export class SecuritiesSearchService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  /** One page of what `text` finds; of the whole list when it is empty. */
  async search(
    text: string,
    page = 1,
    now: Date = new Date(),
  ): Promise<FoundSecuritiesDto> {
    const typed = foldForMatch(text).split(' ').filter(Boolean)
    const own = await namedSecurities(this.database.db)
    const names = new Map(own.map((security) => [security.isin, security]))
    const found: CatalogueEntry[] = [
      ...own.filter(
        (security) =>
          typed.length > 0 &&
          matchesSecurity(
            typed,
            foldForMatch(`${security.name} ${security.ticker ?? ''}`).split(
              ' ',
            ),
            security.isin,
          ),
      ),
      ...searchCatalogue(text),
    ]
    const once = [
      ...new Map(
        found.map((entry) => [entry.isin, names.get(entry.isin) ?? entry]),
      ).values(),
    ]
    const end = page * FOUND_PAGE
    return {
      items: await this.priced(
        once.slice(end - FOUND_PAGE, end),
        parisToday(now),
      ),
      nextPage: end < once.length ? page + 1 : null,
    }
  }

  /** Each with the latest price the user has for it. */
  private async priced(
    entries: readonly CatalogueEntry[],
    today: string,
  ): Promise<FoundSecurityDto[]> {
    if (entries.length === 0) return []
    const known = await this.database.db
      .select({ id: securitiesTable.id, isin: securitiesTable.isin })
      .from(securitiesTable)
      .where(
        inArray(
          securitiesTable.isin,
          entries.map((entry) => entry.isin),
        ),
      )
    const prices = await loadPrices(
      this.database.db,
      known.map((security) => security.id),
    )
    const ids = new Map(known.map((security) => [security.isin, security.id]))
    return entries.map(({ isin, name, ticker }) => {
      const id = ids.get(isin)
      const price = id ? priceOn(prices, id, today) : null
      return {
        isin,
        name,
        ticker,
        kind: kindOf(isin),
        priceEur: price?.priceEur ?? null,
        priceDay: price?.day ?? null,
      }
    })
  }
}
