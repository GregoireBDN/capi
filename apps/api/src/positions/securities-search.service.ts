import { Inject, Injectable } from '@nestjs/common'
import { eq, inArray } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import { securitiesTable, securityLabelsTable } from '#/database/schema'
import {
  type CatalogueEntry,
  commonSecurities,
  matchesSecurity,
  searchCatalogue,
} from './catalogue/catalogue'
import type { FoundSecurityDto } from './dto/securities-search.dto'
import { loadPrices } from './positions.repository'
import { priceOn } from './valuation'

/** Results of one search: a phone's screen or two. */
const RESULTS_MAX = 20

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

  /** What `text` finds; the most common ones when it is empty. */
  async search(
    text: string,
    now: Date = new Date(),
  ): Promise<FoundSecurityDto[]> {
    const typed = foldForMatch(text).split(' ').filter(Boolean)
    const listed =
      typed.length === 0
        ? commonSecurities()
        : searchCatalogue(text, RESULTS_MAX)
    const own = await this.named()
    const names = new Map(own.map((security) => [security.isin, security]))
    const found: CatalogueEntry[] = [
      ...own.filter((security) =>
        typed.length === 0
          ? false
          : matchesSecurity(
              typed,
              foldForMatch(`${security.name} ${security.ticker ?? ''}`).split(
                ' ',
              ),
              security.isin,
            ),
      ),
      ...listed,
    ]
    const once = [
      ...new Map(
        found.map((entry) => [entry.isin, names.get(entry.isin) ?? entry]),
      ).entries(),
    ]
      .slice(0, RESULTS_MAX)
      .map(([, entry]) => entry)
    return this.priced(once, parisToday(now))
  }

  /** The securities the user named, on a line or a dividend. */
  private named() {
    const l = securityLabelsTable
    return this.database.db
      .select({
        isin: securitiesTable.isin,
        name: l.name,
        ticker: securitiesTable.ticker,
      })
      .from(l)
      .innerJoin(securitiesTable, eq(securitiesTable.id, l.securityId))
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
        priceEur: price?.priceEur ?? null,
        priceDay: price?.day ?? null,
      }
    })
  }
}
