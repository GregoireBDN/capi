import { isTooMany, lookAtDocument } from '@capi/shared/document-look'
import type { DocumentReader } from '@capi/shared/document-look'
import { queryOptions } from '@tanstack/react-query'
import { keyOf } from '#/lib/phone-folders'
import type { PickedFile } from '#/lib/pick-files'
import { refusal } from '#/lib/refusal'
import type { ApiError } from '#/lib/session-fetch'
import { isSignedOut } from '#/lib/session-fetch'
import { readPayslipPdf } from '#/salary/queries'
import { identifyFile, inspectFile } from '#/statements/queries'

const READER: DocumentReader<PickedFile> = {
  identify: identifyFile,
  readPayslip: readPayslipPdf,
  inspect: inspectFile,
  refusal,
}

/** The API reads so many files a minute. */
const tooMany = (error: unknown): error is ApiError => isTooMany(refusal(error))

const WAITS = 8
/** What the API says of a document, asked once. */
export const seenQuery = (file: PickedFile, payslips: boolean) =>
  queryOptions({
    queryKey: ['filing', keyOf(file), payslips],
    queryFn: () => lookAtDocument(file, payslips, READER),
    // Many shared at once: the API reads so many a minute, the next ones wait.
    retry: (count, error) =>
      count < (tooMany(error) ? WAITS : 2) && !isSignedOut(error),
    retryDelay: (count, error) =>
      tooMany(error) ? (error.retryAfter ?? 15) * 1000 : 1000 * 2 ** count,
    staleTime: Infinity,
    gcTime: Infinity,
  })
