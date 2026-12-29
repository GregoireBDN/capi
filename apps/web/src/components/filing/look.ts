import { isTooMany, lookAtDocument } from '@capi/shared/document-look'
import type { DocumentReader } from '@capi/shared/document-look'
import { queryOptions } from '@tanstack/react-query'
import {
  importProfilesControllerInspect,
  importsControllerIdentify,
} from '#/api'
import { readPayslipPdf } from '#/components/payslips'
import { ApiRequestError, unwrap } from '#/lib/queries'
import type { Added } from './filing-run'

const refusal = (error: unknown) =>
  error instanceof ApiRequestError
    ? { status: error.status, apiMessage: error.apiMessage }
    : null

const READER: DocumentReader<File> = {
  identify: (file) =>
    unwrap(importsControllerIdentify({ body: { file }, throwOnError: false })),
  readPayslip: readPayslipPdf,
  inspect: (file) =>
    unwrap(
      importProfilesControllerInspect({ body: { file }, throwOnError: false }),
    ),
  refusal,
}

const WAITS = 8
const TURN_MS = 15_000

/** What the API says of a document, asked once. */
export const seenQuery = ({ key, file }: Added, payslips: boolean) =>
  queryOptions({
    queryKey: ['filing', key, payslips],
    queryFn: () => lookAtDocument(file, payslips, READER),
    // Many added at once: the API reads so many a minute, the next ones wait.
    retry: (count, error) => count < (isTooMany(refusal(error)) ? WAITS : 2),
    retryDelay: (count, error) =>
      isTooMany(refusal(error)) ? TURN_MS : 1000 * 2 ** count,
    staleTime: Infinity,
    gcTime: Infinity,
  })
