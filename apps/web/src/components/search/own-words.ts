import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { namedBy } from '@capi/shared/own-words'
import type { NameableItem } from '@capi/shared/own-words'
import {
  ownWordsControllerForget,
  ownWordsControllerLearn,
  ownWordsControllerList,
  ownWordsControllerShops,
} from '#/api/sdk.gen'
import { unwrap } from '#/lib/queries'
import { PLAIN, shopThing } from './entries'
import type { SearchEntry } from './entries'

/** Something a word can name, as the search draws it. */
export interface Nameable extends NameableItem, Pick<SearchEntry, 'mark'> {}

const shopsQuery = queryOptions({
  queryKey: ['assistant', 'shops'] as const,
  queryFn: () => unwrap(ownWordsControllerShops({ throwOnError: false })),
})

/** The search's own rows, and the shops the user pays. */
export function useNameables(entries: readonly SearchEntry[]): Nameable[] {
  const shops = useQuery(shopsQuery)
  return useMemo(
    () => [
      // Named, not read: without what they cost or hold.
      ...entries.map(({ kind, id, name, also, mark }) => ({
        kind,
        id,
        name,
        also,
        mark,
      })),
      ...(shops.data?.names ?? []).map((name) => ({
        kind: 'shop',
        id: name,
        name,
        mark: shopThing(name, PLAIN).mark,
      })),
    ],
    [entries, shops.data],
  )
}

/** The words Capi was taught. */
export const wordsQuery = queryOptions({
  queryKey: ['assistant', 'words'] as const,
  queryFn: () => unwrap(ownWordsControllerList({ throwOnError: false })),
})

export const learnWord = (word: string, item: NameableItem) =>
  unwrap(
    ownWordsControllerLearn({
      body: { word, ...namedBy(item) },
      throwOnError: false,
    }),
  )

export const forgetWord = (id: string) =>
  unwrap(ownWordsControllerForget({ path: { id }, throwOnError: false }))
