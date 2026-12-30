import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { namedBy } from '@capi/shared/own-words'
import type { NameableItem } from '@capi/shared/own-words'
import { ANSWER_TONE } from '@capi/shared/tones'
import {
  ownWordsControllerForget,
  ownWordsControllerLearn,
  ownWordsControllerList,
  ownWordsControllerShops,
} from '#/api/sdk.gen'
import { dataOf } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { shopThing } from './entries'
import type { SearchEntry } from './entries'

/** Something a word can name, as the search draws it. */
export interface Nameable extends NameableItem, Pick<SearchEntry, 'mark'> {}

const shopsQuery = queryOptions({
  queryKey: ['assistant', 'shops'] as const,
  queryFn: () => dataOf(ownWordsControllerShops<true>()),
})

/** The search's own rows, and the shops the user pays. */
export function useNameables(entries: readonly SearchEntry[]): Nameable[] {
  const plain = useTheme()[ANSWER_TONE]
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
        mark: shopThing(name, plain).mark,
      })),
    ],
    [entries, shops.data, plain],
  )
}

/** The words Capi was taught. */
export const wordsQuery = queryOptions({
  queryKey: ['assistant', 'words'] as const,
  queryFn: () => dataOf(ownWordsControllerList<true>()),
})

export const learnWord = (word: string, item: NameableItem) =>
  dataOf(ownWordsControllerLearn<true>({ body: { word, ...namedBy(item) } }))

export const forgetWord = (id: string) =>
  dataOf(ownWordsControllerForget<true>({ path: { id } }))
