import { undoDescription } from '@capi/shared/statements'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '@capi/ui'
import { useState } from 'react'
import { toast } from 'sonner'
import { importsControllerFindOne, importsControllerRemove } from '#/api'
import type { ImportDetailDto, ImportSummaryDto } from '#/api'
import { bankKeys } from '#/components/bank-connections'
import { importKeys, unwrap } from './api'
import { genericErrorMessage } from './errors'
import { plural } from './format'

/** What the toast says once an import is undone or a preview thrown away. */
function removedMessage(result: {
  result: string
  removedTransactions: number
  restoredManual: number
}): string {
  if (result.result !== 'undone') return 'Aperçu supprimé'
  const removed = plural(
    result.removedTransactions,
    'opération supprimée',
    'opérations supprimées',
  )
  const restored =
    result.restoredManual > 0
      ? `, ${plural(result.restoredManual, 'saisie remise', 'saisies remises')}`
      : ''
  return `Import annulé : ${removed}${restored}`
}

/** « Annuler cet import ? », with what undoing loses (#371). */
function UndoDialog({
  detail,
  loading,
  onClose,
  onConfirm,
}: {
  detail: ImportDetailDto | null
  loading: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <ConfirmDialog
      open={detail !== null}
      onOpenChange={(open) => {
        if (!open && !loading) onClose()
      }}
      onConfirm={onConfirm}
      title="Annuler cet import ?"
      description={
        detail
          ? undoDescription({
              fileName: detail.fileName,
              accountName: detail.accountName,
              inserted: detail.counts.inserted,
              edited: detail.undo?.editedCount ?? 0,
              absorbed: detail.undo?.absorbedManualCount ?? 0,
            })
          : undefined
      }
      confirmLabel="Annuler l’import"
      cancelLabel="Conserver"
      variant="danger"
      loading={loading}
    />
  )
}

/**
 * What an import of the list can do: be undone (after the question that
 * counts what undoing loses, #371), have its preview reopened or thrown away.
 * `dialog` is that question, to render once.
 */
export function useImportActions(onResume: (detail: ImportDetailDto) => void) {
  const queryClient = useQueryClient()
  const [toUndo, setToUndo] = useState<ImportDetailDto | null>(null)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: importKeys.imports }),
      queryClient.invalidateQueries({ queryKey: importKeys.accounts }),
      queryClient.invalidateQueries({ queryKey: bankKeys.all }),
    ])
  const detailOf = (item: ImportSummaryDto) =>
    unwrap(
      importsControllerFindOne({ path: { id: item.id }, throwOnError: false }),
    )
  const onError = async (error: unknown) => {
    toast.error(genericErrorMessage(error))
    await refresh()
  }

  const remove = useMutation({
    mutationFn: (item: ImportSummaryDto) =>
      unwrap(
        importsControllerRemove({ path: { id: item.id }, throwOnError: false }),
      ),
    onSuccess: async (result) => {
      setToUndo(null)
      await refresh()
      toast.success(removedMessage(result))
    },
    onError: (error) => toast.error(genericErrorMessage(error)),
  })
  const prepareUndo = useMutation({
    mutationFn: detailOf,
    onSuccess: (detail) => setToUndo(detail),
    onError,
  })
  const resume = useMutation({
    mutationFn: detailOf,
    onSuccess: (detail) => {
      if (detail.status === 'pending' && detail.preview) onResume(detail)
      else void refresh()
    },
    onError,
  })

  const busyId = remove.isPending
    ? remove.variables.id
    : resume.isPending
      ? resume.variables.id
      : undefined

  const dialog = (
    <UndoDialog
      detail={toUndo}
      loading={remove.isPending}
      onClose={() => setToUndo(null)}
      onConfirm={() => {
        if (toUndo) remove.mutate(toUndo)
      }}
    />
  )

  return {
    busyId,
    dialog,
    undo: (item: ImportSummaryDto) => prepareUndo.mutate(item),
    discard: (item: ImportSummaryDto) => remove.mutate(item),
    resume: (item: ImportSummaryDto) => resume.mutate(item),
  }
}
