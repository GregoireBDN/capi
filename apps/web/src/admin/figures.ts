import { blocksOf, countedOf, testersOf } from '@capi/shared/usage-reading'
import type { UsageFigures } from '@capi/shared/usage-reading'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { adminUsageControllerRead } from '#/api'
import { adminUsersKeys } from '#/components/admin-users'
import { unwrap } from '#/lib/queries'

/** The figures read once for every page (#1683). */
function read(figures: UsageFigures) {
  const testers = testersOf(figures)
  return {
    figures,
    today: figures.today,
    testers,
    /** « sur N » of the pages, gestures and blockages. */
    base: countedOf(testers).length,
    blocks: blocksOf(figures, testers),
  }
}
export type Figures = ReturnType<typeof read>

const adminFiguresQuery = queryOptions({
  queryKey: [...adminUsersKeys.admin, 'usage'] as const,
  queryFn: () => unwrap(adminUsageControllerRead({ throwOnError: false })),
  select: read,
})

export const useFigures = () => useQuery(adminFiguresQuery)
