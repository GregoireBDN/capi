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
      toast.success(
        result.result === 'undone'
          ? `Import annulé : ${plural(result.removedTransactions, 'opération supprimée', 'opérations supprimées')}${
              result.restoredManual > 0
                ? `, ${plural(result.restoredManual, 'saisie remise', 'saisies remises')}`
                : ''
            }`
          : 'Aperçu supprimé',
      )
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
    <ConfirmDialog
      open={toUndo !== null}
      onOpenChange={(open) => {
        if (!open && !remove.isPending) setToUndo(null)
      }}
      onConfirm={() => {
        if (toUndo) remove.mutate(toUndo)
      }}
      title="Annuler cet import ?"
      description={
        toUndo
          ? undoDescription({
              fileName: toUndo.fileName,
              accountName: toUndo.accountName,
              inserted: toUndo.counts.inserted,
              edited: toUndo.undo?.editedCount ?? 0,
              absorbed: toUndo.undo?.absorbedManualCount ?? 0,
            })
          : undefined
      }
      confirmLabel="Annuler l’import"
      cancelLabel="Conserver"
      variant="danger"
      loading={remove.isPending}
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
