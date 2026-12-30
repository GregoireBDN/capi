import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { isMonth } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'

/** `?month=` of old links, accepted and dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
})

/**
 * Épargne left Patrimoine as Réserves (#996): old links and bookmarks to
 * `/savings` land on the plan.
 */
export const Route = createFileRoute('/_app/savings')({
  validateSearch: checkedSearch((search: Record<string, unknown>) => {
    const { month } = searchSchema.parse(search)
    return month ? { month } : {}
  }),
  beforeLoad: () => {
    throw redirect({ to: ROUTES.reserves, replace: true })
  },
})
