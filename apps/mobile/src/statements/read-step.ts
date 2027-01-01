import {
  isUnrecognisedFormat,
  mayReadAgain,
  uploadErrorMessage,
} from '@capi/shared/import-errors'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { CsvInspectionDto, ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { inspectFile, previewFile, refusal } from './queries'
import { stepRead } from './queue'
import type { Step } from './queue'

export type StatementItem = Extract<Step['item'], { kind: 'statement' }>

type Reading =
  | { detail: ImportDetailDto }
  /** No reader knows it: its columns are asked, once for this bank. */
  | { unknown: CsvInspectionDto }

async function readStatement(
  { file, statement }: StatementItem,
  accountId: string,
): Promise<Reading> {
  try {
    return { detail: await previewFile(file, accountId, { statement }) }
  } catch (error) {
    if (!isUnrecognisedFormat(refusal(error))) throw error
    return { unknown: await inspectFile(file) }
  }
}

/**
 * Reads the statement of the step open, once its account is known: once
 * only, even if the page is left and drawn again meanwhile.
 */
export function useReadStep(
  { key, importId }: Step,
  item: StatementItem,
  onRead?: (importId: string) => void,
) {
  const assistant = useModules()('assistant')
  const { accountId, file, statement } = item
  const { data, error, fetchStatus, refetch } = useQuery({
    queryKey: ['steps', file.uri, statement, accountId],
    queryFn: () => readStatement(item, accountId ?? ''),
    enabled: accountId !== null && importId === null,
    retry: false,
    staleTime: Infinity,
  })
  const detail = data && 'detail' in data ? data.detail : null
  useEffect(() => {
    if (!detail || importId !== null) return
    stepRead(key, detail)
    onRead?.(detail.id)
    // Once read; what it leads to may be another function meanwhile.
  }, [detail])
  useEffect(() => {
    if (error) haptic.refused()
  }, [error])
  return {
    failure: error
      ? {
          message: uploadErrorMessage(refusal(error), assistant),
          /** Reads it again; null: Capi refused the file itself (#1888). */
          again: mayReadAgain(refusal(error)) ? () => void refetch() : null,
          busy: fetchStatus !== 'idle',
        }
      : null,
    unknown:
      data && 'unknown' in data && importId === null ? data.unknown : null,
  }
}
