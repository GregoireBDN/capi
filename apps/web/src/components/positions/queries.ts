import { useModuleQuery } from '#/lib/modules'
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from '@tanstack/react-query'
import { dashboardKeys } from '#/components/shared'
import type { QueryClient } from '@tanstack/react-query'
import {
  dividendProposalsControllerList,
  dividendProposalsControllerRefuse,
  dividendProposalsControllerTakeBack,
  dividendsControllerCreate,
  dividendsControllerList,
  dividendsControllerRemove,
  dividendsControllerUpdate,
  positionsControllerGet,
  positionsControllerRemoveLine,
  positionsControllerRemoveStatement,
  positionsControllerSetCash,
  positionsControllerSetPrices,
  positionsControllerTrade,
  positionsControllerUpsertLine,
  securitiesControllerSetPrice,
  securitiesSearchControllerSearch,
} from '#/api'
import type {
  DividendProposalDto,
  SaveDividendDto,
  SetPricesDto,
  TradeDto,
  UpsertLineDto,
} from '#/api/types.gen'
import { afterSnapshotsChanged } from '#/components/account-core'
import { referenceKeys, unwrap } from '#/lib/queries'

/** A PEA's lines (ADR 0006): under the account's key, refreshed with it. */
export const positionKeys = {
  account: (id: string) =>
    [...referenceKeys.accounts, id, 'positions'] as const,
  securities: ['securities'] as const,
  found: (typed: string) => ['securities', 'search', typed] as const,
  dividends: (id: string) =>
    [...referenceKeys.accounts, id, 'dividends'] as const,
  foundDividends: [...referenceKeys.accounts, 'dividends-found'] as const,
}

export function positionsQuery(accountId: string) {
  return queryOptions({
    queryKey: positionKeys.account(accountId),
    queryFn: () =>
      unwrap(
        positionsControllerGet({
          path: { id: accountId },
          throwOnError: false,
        }),
      ),
    staleTime: 0,
  })
}

/** What a name, a ticker or an ISIN finds, page by page; all of them for ''. */
export const securitySearchQuery = (typed: string) =>
  infiniteQueryOptions({
    queryKey: positionKeys.found(typed),
    queryFn: ({ pageParam }) =>
      unwrap(
        securitiesSearchControllerSearch({
          query: { q: typed, page: pageParam },
          throwOnError: false,
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage,
    placeholderData: keepPreviousData,
  })

export function upsertLine(
  accountId: string,
  isin: string,
  body: UpsertLineDto,
) {
  return unwrap(
    positionsControllerUpsertLine({
      path: { id: accountId, isin },
      body,
      throwOnError: false,
    }),
  )
}

/** More of a title held bought, or some sold, as of today (#1956). */
export function tradeLine(accountId: string, isin: string, body: TradeDto) {
  return unwrap(
    positionsControllerTrade({
      path: { id: accountId, isin },
      body,
      throwOnError: false,
    }),
  )
}

export function removeLine(accountId: string, isin: string) {
  return unwrap(
    positionsControllerRemoveLine({
      path: { id: accountId, isin },
      throwOnError: false,
    }),
  )
}

export function setCash(accountId: string, cashCents: number) {
  return unwrap(
    positionsControllerSetCash({
      path: { id: accountId },
      body: { cashCents },
      throwOnError: false,
    }),
  )
}

/** Today's prices of several titles held, all or none (#1990). */
export function setPrices(accountId: string, body: SetPricesDto) {
  return unwrap(
    positionsControllerSetPrices({
      path: { id: accountId },
      body,
      throwOnError: false,
    }),
  )
}

export function removeStatement(accountId: string, asOf: string) {
  return unwrap(
    positionsControllerRemoveStatement({
      path: { id: accountId, asOf },
      throwOnError: false,
    }),
  )
}

export function setPrice(isin: string, day: string, priceEur: string) {
  return unwrap(
    securitiesControllerSetPrice({
      path: { isin, day },
      body: { priceEur },
      throwOnError: false,
    }),
  )
}

/**
 * Lines and prices change the account's computed values: its performance,
 * the lists, the net worth and Épargne (the account keys cover the lines).
 */
export function afterPositionsChanged(queryClient: QueryClient) {
  return Promise.all([
    afterSnapshotsChanged(queryClient),
    queryClient.invalidateQueries({ queryKey: positionKeys.securities }),
  ])
}

/** A PEA's or a compte-titres' dividends (#414), information only. */
export function dividendsQuery(accountId: string) {
  return queryOptions({
    queryKey: positionKeys.dividends(accountId),
    queryFn: () =>
      unwrap(
        dividendsControllerList({
          path: { id: accountId },
          throwOnError: false,
        }),
      ),
  })
}

export function createDividend(accountId: string, body: SaveDividendDto) {
  return unwrap(
    dividendsControllerCreate({
      path: { id: accountId },
      body,
      throwOnError: false,
    }),
  )
}

export function updateDividend(
  accountId: string,
  dividendId: string,
  body: SaveDividendDto,
) {
  return unwrap(
    dividendsControllerUpdate({
      path: { id: accountId, dividendId },
      body,
      throwOnError: false,
    }),
  )
}

export function removeDividend(accountId: string, dividendId: string) {
  return unwrap(
    dividendsControllerRemove({
      path: { id: accountId, dividendId },
      throwOnError: false,
    }),
  )
}

/** A PEA's or a compte-titres' lines, with the investments module (#982). */
export function usePositions(accountId: string, enabled: boolean) {
  return useModuleQuery('investments', {
    ...positionsQuery(accountId),
    enabled,
  })
}

/** What the titles held paid, to confirm or refuse (#1658). */
export const foundDividendsQuery = queryOptions({
  queryKey: positionKeys.foundDividends,
  queryFn: () =>
    unwrap(dividendProposalsControllerList({ throwOnError: false })),
})

type Found = Pick<DividendProposalDto, 'accountId' | 'announcedId'>

const foundPath = ({ accountId: id, announcedId }: Found) => ({
  path: { id, announcedId },
  throwOnError: false as const,
})

/** « Pas reçu », remembered on that account. */
export const refuseDividend = (found: Found) =>
  unwrap(dividendProposalsControllerRefuse(foundPath(found)))

export const takeRefusalBack = (found: Found) =>
  unwrap(dividendProposalsControllerTakeBack(foundPath(found)))

/**
 * A dividend confirmed, refused or deleted: the accounts' lists, and what
 * « À faire » still proposes. No value and no total moves.
 */
export function afterDividendsChanged(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: referenceKeys.accounts }),
    queryClient.invalidateQueries({ queryKey: dashboardKeys.todos }),
  ])
}
