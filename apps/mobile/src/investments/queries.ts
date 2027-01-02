import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from '@tanstack/react-query'
import {
  accountSnapshotsControllerClearInvestedBase,
  accountSnapshotsControllerSetInvestedBase,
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
  transactionsControllerList,
} from '#/api'
import type {
  InvestedBaseDto,
  DividendProposalDto,
  SaveDividendDto,
  SetPricesDto,
  TradeDto,
  UpsertLineDto,
} from '#/api/types.gen'
import { withIds } from '@capi/shared/dividend-found'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

/** The lines of a PEA or a compte-titres as of today, and its statements. */
export const positionsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['accounts', accountId, 'positions'],
    queryFn: () =>
      dataOf(positionsControllerGet<true>({ path: { id: accountId } })),
    staleTime: 0,
  })

/** What a name, a ticker or an ISIN finds, page by page; all of them for ''. */
export const securitySearchQuery = (typed: string) =>
  infiniteQueryOptions({
    queryKey: ['securities', 'search', typed],
    queryFn: ({ pageParam }) =>
      dataOf(
        securitiesSearchControllerSearch<true>({
          query: { q: typed, page: pageParam },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage,
    placeholderData: keepPreviousData,
  })

/** A PEA's or a compte-titres' dividends (#414), newest first, information only. */
export const dividendsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['accounts', accountId, 'dividends'],
    queryFn: () =>
      dataOf(dividendsControllerList<true>({ path: { id: accountId } })),
    staleTime: 0,
  })

/** Latest linked transfers shown on the account page. */
const LINKED_TRANSFERS_SHOWN = 10

/** The bank transfers linked to an investment account (#296), newest first. */
export const linkedTransfersQuery = (accountId: string) =>
  queryOptions({
    // Under `transactions`: read again with every transaction edit.
    queryKey: ['transactions', 'linked', accountId],
    queryFn: () =>
      dataOf(
        transactionsControllerList<true>({
          query: {
            counterpartAccountId: accountId,
            limit: LINKED_TRANSFERS_SHOWN,
            sort: 'date_desc',
          },
        }),
      ),
    staleTime: 0,
  })

/** A line added or changed as of today (the past is never rewritten). */
export const saveLine = (
  accountId: string,
  isin: string,
  body: UpsertLineDto,
) =>
  dataOf(
    positionsControllerUpsertLine<true>({
      path: { id: accountId, isin },
      body,
    }),
  )

/** More of a title held bought, or some sold, as of today (#1956). */
export const tradeLine = (accountId: string, isin: string, body: TradeDto) =>
  dataOf(
    positionsControllerTrade<true>({ path: { id: accountId, isin }, body }),
  )

/** A line taken off: it no longer counts from today. */
export const removeLine = (accountId: string, isin: string) =>
  positionsControllerRemoveLine<true>({ path: { id: accountId, isin } })

/** « Liquidités » as of today. */
export const saveCash = (accountId: string, cashCents: number) =>
  dataOf(
    positionsControllerSetCash<true>({
      path: { id: accountId },
      body: { cashCents },
    }),
  )

/** Today's prices of several titles held, all or none (#1990). */
export const savePrices = (accountId: string, body: SetPricesDto) =>
  dataOf(positionsControllerSetPrices<true>({ path: { id: accountId }, body }))

/** A statement of the lines taken away, with the value it gave. */
export const removeStatement = (accountId: string, asOf: string) =>
  positionsControllerRemoveStatement<true>({ path: { id: accountId, asOf } })

/** A security's price on a day, typed by hand (« manuel »). */
export const savePrice = (isin: string, day: string, priceEur: string) =>
  securitiesControllerSetPrice<true>({
    path: { isin, day },
    body: { priceEur },
  })

/** What the owner invested up to a day (#360), or none again (null). */
export const saveInvestedBase = (
  accountId: string,
  base: InvestedBaseDto | null,
) =>
  base
    ? accountSnapshotsControllerSetInvestedBase<true>({
        path: { id: accountId },
        body: base,
      })
    : accountSnapshotsControllerClearInvestedBase<true>({
        path: { id: accountId },
      })

/** A dividend added (no id), corrected, or removed (no body). */
export const saveDividend = (
  accountId: string,
  dividendId: string | undefined,
  body: SaveDividendDto,
) =>
  dataOf(
    dividendId
      ? dividendsControllerUpdate<true>({
          path: { id: accountId, dividendId },
          body,
        })
      : dividendsControllerCreate<true>({ path: { id: accountId }, body }),
  )

export const removeDividend = (accountId: string, dividendId: string) =>
  dividendsControllerRemove<true>({ path: { id: accountId, dividendId } })

/** What the titles held paid, to confirm or refuse (#1658), newest first. */
export const foundDividendsQuery = queryOptions({
  queryKey: ['accounts', 'dividends-found'],
  queryFn: () => dataOf(dividendProposalsControllerList<true>()),
  select: withIds<DividendProposalDto>,
})

type Found = Pick<DividendProposalDto, 'accountId' | 'announcedId'>

/** « Pas reçu », remembered on that account; `À faire` is read again. */
export const refuseDividend = ({ accountId: id, announcedId }: Found) =>
  dividendProposalsControllerRefuse<true>({
    path: { id, announcedId },
  }).then(refreshAll)

export const takeRefusalBack = ({ accountId: id, announcedId }: Found) =>
  dividendProposalsControllerTakeBack<true>({
    path: { id, announcedId },
  }).then(refreshAll)

/**
 * Lines, prices, values and what was invested change the account's
 * figures, the lists, the net worth and the dashboard: all read again.
 */
export const afterInvestmentChanged = () =>
  Promise.all([
    refreshAll(),
    queryClient.invalidateQueries({ queryKey: ['securities'] }),
  ])
