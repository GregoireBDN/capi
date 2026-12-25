import { keepPreviousData, queryOptions } from '@tanstack/react-query'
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
import type { PickedFile } from '#/lib/pick-files'
import { dataOf } from '#/lib/queries'

/**
 * Payslips (#791): information only, never income. Nothing here changes a
 * balance or a statistic. Under `payslips`, read again by `refreshAll`.
 */

/** A year's payslips; without `year`, the latest year with one. */
export const payslipsQuery = (year?: number) =>
  queryOptions({
    queryKey: ['payslips', 'year', year ?? 'latest'],
    queryFn: () =>
      dataOf(
        payslipsControllerList<true>(year ? { query: { year } } : undefined),
      ),
    placeholderData: keepPreviousData,
  })

export const payslipQuery = (id: string) =>
  queryOptions({
    queryKey: ['payslips', 'one', id],
    queryFn: () => dataOf(payslipsControllerGet<true>({ path: { id } })),
  })

/** What Capi checks of a payslip before it is added; nothing is written. */
export const previewPayslip = (body: PayslipInputDto) =>
  dataOf(payslipsControllerPreview<true>({ body }))

export const createPayslip = (body: CreatePayslipDto) =>
  dataOf(payslipsControllerCreate<true>({ body }))

export const updatePayslip = (id: string, body: UpdatePayslipDto) =>
  dataOf(payslipsControllerUpdate<true>({ path: { id }, body }))

export const removePayslip = (id: string) =>
  payslipsControllerRemove<true>({ path: { id } })

/**
 * Reads a payslip PDF on the server (#792): its fields and their preview,
 * nothing written. A file is an address on the phone, which the generated
 * serializer would write as text: the form is built here.
 */
export const readPayslipPdf = (file: PickedFile) =>
  dataOf(
    payslipsControllerRead<true>({
      body: {
        file: (file.file ?? {
          uri: file.uri,
          name: file.name,
          type: file.type,
        }) as Blob,
      },
      bodySerializer: (body: unknown) => {
        const form = new FormData()
        form.append('file', (body as { file: Blob }).file)
        return form
      },
    }),
  )
