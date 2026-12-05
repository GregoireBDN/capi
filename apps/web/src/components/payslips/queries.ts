import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  payslipsControllerCreate,
  payslipsControllerList,
  payslipsControllerPreview,
  payslipsControllerRemove,
  payslipsControllerUpdate,
} from '#/api'
import type {
  CreatePayslipDto,
  PayslipInputDto,
  UpdatePayslipDto,
} from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'

/**
 * Payslips (#791): information only, never income. Nothing here changes a
 * balance or a statistic.
 */
export const payslipKeys = {
  all: ['payslips'] as const,
  year: (year: number | undefined) =>
    ['payslips', 'year', year ?? 'default'] as const,
}

/** A year's payslips; without `year`, the latest year with one. */
export function payslipsQuery(year?: number) {
  return queryOptions({
    queryKey: payslipKeys.year(year),
    queryFn: () =>
      unwrap(
        payslipsControllerList({
          ...(year ? { query: { year } } : {}),
          throwOnError: false,
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

export function previewPayslip(body: PayslipInputDto) {
  return unwrap(payslipsControllerPreview({ body, throwOnError: false }))
}

export function createPayslip(body: CreatePayslipDto) {
  return unwrap(payslipsControllerCreate({ body, throwOnError: false }))
}

export function updatePayslip(id: string, body: UpdatePayslipDto) {
  return unwrap(
    payslipsControllerUpdate({ path: { id }, body, throwOnError: false }),
  )
}

export function removePayslip(id: string) {
  return unwrap(payslipsControllerRemove({ path: { id }, throwOnError: false }))
}

export async function afterPayslipsChanged(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ queryKey: payslipKeys.all })
}

/** A French message for a failed write. */
export function payslipErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) return 'Ce mois a déjà sa fiche de paie.'
    if (error.status === 400) return 'Vérifiez les montants et la date.'
    if (error.status === 404) return 'Cette fiche n’existe plus.'
  }
  return 'Impossible d’enregistrer la fiche de paie.'
}
