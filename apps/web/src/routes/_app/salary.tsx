import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { SalaryPage } from '#/components/payslips'
import type { SalarySearch } from '#/components/payslips'

/**
 * `?year=YYYY` (absent = the latest year with a payslip, else this one),
 * `?month=YYYY-MM` the cheque's month, `?payslip=<id>` the one opened (#1713).
 */
const searchSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2099).optional().catch(undefined),
  month: z
    .string()
    .regex(/^20\d{2}-(?:0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  payslip: z.uuid().optional().catch(undefined),
})

export const Route = createFileRoute('/_app/salary')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): SalarySearch => {
      const { year, month, payslip } = searchSchema.parse(search)
      return {
        ...(year && { year }),
        ...(month && { month }),
        ...(payslip && { payslip }),
      }
    },
  ),
  head: () => ({ meta: [{ title: 'Salaire · Capi' }] }),
  component: SalaryRoute,
})

function SalaryRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SalaryPage
      search={search}
      onSearch={(next) => void navigate({ search: next, resetScroll: false })}
    />
  )
}
