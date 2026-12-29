import { fileDocuments } from '@capi/shared/document-finish'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  afterVaultChanged,
  documentErrorMessage,
  fileDocument,
} from '#/components/documents'
import { startSteps } from '#/components/import'
import { ROUTES } from '#/lib/routes'
import { toast } from '#/lib/toast'
import { dropDocument, showDocument } from './filing-run'
import { isReady, isSeen } from './use-filing'
import type { useFiling } from './use-filing'

/**
 * « Terminer » (#1647): each document goes where it was said, those filed
 * leave the list. Then « La suite » when something is left to do; one
 * statement alone is read on Relevés, whose preview opens by itself.
 */
export function useFinish({
  documents,
  payslips,
  assistant,
}: ReturnType<typeof useFiling>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  const finish = async () => {
    // One said ready before may ask again: its account was archived since.
    const lacking = documents.findIndex((each) => !isReady(each))
    if (lacking >= 0) return showDocument(lacking)
    setBusy(true)
    const { items, kept, read, failed } = await fileDocuments(
      documents.filter(isSeen),
      { payslips, assistant },
      (file, fields) => fileDocument({ ...fields, file }),
    )
    setBusy(false)
    // Papers only: they are all done, there is nothing to go on with.
    const several = read.length > 0 && startSteps(items)
    const done = new Set([...kept, ...read])
    const dropDone = () => {
      for (const { key, file } of documents)
        if (done.has(file)) dropDocument(key)
    }
    if (kept.length > 0) void afterVaultChanged(queryClient)
    if (failed) {
      dropDone()
      showDocument(failed.at)
      return void toast.error(documentErrorMessage(failed.error))
    }
    if (read.length === 0 && kept.length > 0)
      toast.success(
        kept.length > 1 ? `${kept.length} documents rangés` : 'Document rangé',
      )
    // Left first: an empty « Ranger » goes back to Relevés by itself.
    await navigate({ to: several ? ROUTES.importNext : ROUTES.import })
    dropDone()
  }
  return { busy, finish: () => void finish() }
}
