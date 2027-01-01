import { titleBody } from '@capi/shared/titles'
import type { TitleDraft } from '@capi/shared/titles'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useRef } from 'react'
import {
  afterPositionsChanged,
  positionsQuery,
  removeLine,
  upsertLine,
} from '#/components/positions'
import { forgetModules } from '#/lib/module-guard'
import { accountsQuery } from '#/lib/queries'
import { emptyAccount } from './first-account'

/**
 * What the PEA (or the compte-titres) of the first steps holds (#1955): the
 * one the user has, or the one made with its first title, never before.
 */
export function useTitles(kind: 'brokerage' | 'securities') {
  const queryClient = useQueryClient()
  const router = useRouter()
  /** Made by a try whose title was refused: used by the next one. */
  const made = useRef<string>(undefined)
  const accounts = useQuery(accountsQuery)
  const own = accounts.data?.find(
    (account) => account.type === kind && account.archivedAt === null,
  )
  const positions = useQuery({
    ...positionsQuery(own?.id ?? ''),
    enabled: own !== undefined,
  })
  const keep = useMutation({
    mutationFn: async (draft: TitleDraft) => {
      made.current ??= own?.id ?? (await emptyAccount(queryClient, kind)).id
      await upsertLine(made.current, draft.title.isin, titleBody(draft))
      await afterPositionsChanged(queryClient)
      if (own) return
      // Its module was switched on: the app reads it again.
      forgetModules()
      await router.invalidate()
    },
  })
  const drop = useMutation({
    mutationFn: async (isin: string) => {
      if (own) await removeLine(own.id, isin)
      await afterPositionsChanged(queryClient)
    },
  })
  return {
    lines: positions.data?.lines ?? [],
    totalCents: positions.data?.totals.pricedValueCents ?? 0,
    keep,
    drop,
  }
}
