import {
  isUnrecognisedFormat as isUnrecognisedFormatOf,
  mayReadAgain as mayReadAgainOf,
  uploadErrorMessage as uploadErrorMessageOf,
  profileErrorMessage as profileErrorMessageOf,
  commitErrorMessage as commitErrorMessageOf,
  genericErrorMessage as genericErrorMessageOf,
  fixLineErrorMessage as fixLineErrorMessageOf,
} from '@capi/shared/import-errors'
import type { ApiRefusal } from '@capi/shared/import-errors'
import { ApiRequestError } from './api'

/** What the shared words read of a failed call; null: not an API refusal. */
const refusalOf = (error: unknown): ApiRefusal | null =>
  error instanceof ApiRequestError
    ? { status: error.status, apiMessage: error.apiMessage }
    : null

/** Whether a failed preview is a file of a format the app does not know yet. */
export const isUnrecognisedFormat = (error: unknown): boolean =>
  isUnrecognisedFormatOf(refusalOf(error))

/**
 * French message for a failed `POST /imports/preview`; `assistant`: the
 * user has « Assistant IA » on (#1053), so a PDF Capi cannot read points
 * to Claude.
 */
export const uploadErrorMessage = (error: unknown, assistant = false): string =>
  uploadErrorMessageOf(refusalOf(error), assistant)

/** Whether a file that could not be read may be read by asking again. */
export const mayReadAgain = (error: unknown): boolean =>
  mayReadAgainOf(refusalOf(error))

/** French message for a failed `POST /import-profiles`. */
export const profileErrorMessage = (error: unknown): string =>
  profileErrorMessageOf(refusalOf(error))

/** French message for a failed commit. */
export const commitErrorMessage = (error: unknown): string =>
  commitErrorMessageOf(refusalOf(error))

/** Generic French message for the other calls (accounts, history, delete). */
export const genericErrorMessage = (error: unknown): string =>
  genericErrorMessageOf(refusalOf(error))

/** French message for a failed `PUT /imports/:id/lines/:lineNumber` (#433). */
export const fixLineErrorMessage = (error: unknown): string =>
  fixLineErrorMessageOf(refusalOf(error))
