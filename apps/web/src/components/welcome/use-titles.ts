import { titleBody } from '@capi/shared/titles'
import type { TitleDraft } from '@capi/shared/titles'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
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
 * What the PEA (or the compte-titres) of the first steps holds (#1955), made
 * with its first title, never before. A PEA is the one the user has: the law
 * allows no second one. A compte-titres is another one each time, as every
 * line of « Tu as aussi ? ».
 */
export function useTitles(kind: 'brokerage' | 'securities') {
  const queryClient = useQueryClient()
  const router = useRouter()
  /** The one filled here, also after a try whose title was refused. */
  const [made, setMade] = useState<string>()
  const accounts = useQuery(accountsQuery)
  const own = accounts.data?.find(
    ({ id, type, archivedAt }) =>
      id === made ||
      (kind === 'brokerage' && type === kind && archivedAt === null),
  )
  const positions = useQuery({
    ...positionsQuery(own?.id ?? ''),
    enabled: own !== undefined,
  })
  const keep = useMutation({
    mutationFn: async (draft: TitleDraft) => {
      const id = own?.id ?? made ?? (await emptyAccount(queryClient, kind)).id
      setMade(id)
      await upsertLine(id, draft.title.isin, titleBody(draft))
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
