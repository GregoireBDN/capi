import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { SalaryPage } from '#/components/payslips/SalaryPage'

/** `?year=YYYY` (absent = the latest year with a payslip, else this one). */
const searchSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2099).optional().catch(undefined),
})

export const Route = createFileRoute('/_app/salary')({
  validateSearch: (search: Record<string, unknown>) => {
    const { year } = searchSchema.parse(search)
    return year ? { year } : {}
  },
  head: () => ({ meta: [{ title: 'Salaire · Capi' }] }),
  component: SalaryRoute,
})

function SalaryRoute() {
  const { year } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SalaryPage
      year={year}
      onYearChange={(next) =>
        void navigate({ search: { year: next }, resetScroll: false })
      }
    />
  )
}
