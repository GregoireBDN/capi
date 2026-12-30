import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { isMonth } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'

/** `?month=` of old links, carried to Opérations. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
})

/**
 * Mouvements' « Résumé » left (the owner, 2026-12-12: Budget says the same,
 * better): old links, bookmarks and installed apps opening `/spending` land
 * on Opérations, on the same month.
 */
export const Route = createFileRoute('/_app/spending')({
  validateSearch: checkedSearch((search: Record<string, unknown>) => {
    const { month } = searchSchema.parse(search)
    return month ? { month } : {}
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: ROUTES.transactions, search, replace: true })
  },
})
