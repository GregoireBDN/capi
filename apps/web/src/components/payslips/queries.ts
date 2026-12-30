import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  payslipsControllerCreate,
  payslipsControllerGet,
  payslipsControllerList,
  payslipsControllerPreview,
  payslipsControllerRead,
  payslipsControllerRemove,
  payslipsControllerUpdate,
} from '#/api'
import type {
  CreatePayslipDto,
  PayslipInputDto,
  UpdatePayslipDto,
} from '#/api/types.gen'
import {
  payslipPdfMessage,
  payslipSaveMessage,
} from '@capi/shared/payslip-form'
import { ApiRequestError, unwrap } from '#/lib/queries'

/**
 * Payslips (#791): information only, never income. Nothing here changes a
 * balance or a statistic.
 */
const payslipKeys = {
  all: ['payslips'] as const,
  year: (year: number | undefined) =>
    ['payslips', 'year', year ?? 'default'] as const,
  one: (id: string) => ['payslips', 'one', id] as const,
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

/** One payslip, whatever its year (#1713). */
export const payslipQuery = (id: string) =>
  queryOptions({
    queryKey: payslipKeys.one(id),
    queryFn: () =>
      unwrap(payslipsControllerGet({ path: { id }, throwOnError: false })),
  })

export function previewPayslip(body: PayslipInputDto) {
  return unwrap(payslipsControllerPreview({ body, throwOnError: false }))
}

/** Reads a payslip PDF on the server (#792): its fields and their preview. */
export function readPayslipPdf(file: File) {
  return unwrap(payslipsControllerRead({ body: { file }, throwOnError: false }))
}

/**
 * A French message for a payslip PDF that could not be read; `assistant`:
 * « Assistant IA » is on (#1053), so an unknown layout points to Claude.
 */
export function payslipPdfErrorMessage(
  error: unknown,
  assistant = false,
): string {
  return payslipPdfMessage(refusalOf(error), assistant)
}

function refusalOf(error: unknown) {
  return error instanceof ApiRequestError
    ? { status: error.status, apiMessage: error.apiMessage ?? null }
    : null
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
  return payslipSaveMessage(refusalOf(error))
}
