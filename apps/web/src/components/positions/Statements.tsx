import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from '#/lib/toast'
import { statementWords } from '@capi/shared/positions'
import { formatCalendarDate } from '@capi/shared/money'
import type { PositionsDto } from '#/api/types.gen'
import { useModuleOn } from '#/lib/modules'
import { afterPositionsChanged, removeStatement } from './queries'

/**
 * The statements of a PEA or a compte-titres (#413, #414) by their day, in
 * words (« 3 lignes · saisi »): each one is its day's row of « Historique
 * des valeurs » (#1281), not a list of its own.
 */
export function useStatementNotes(
  statements: PositionsDto['statements'] | undefined,
): ReadonlyMap<string, string> | undefined {
  const assistant = useModuleOn('assistant')
  return useMemo(
    () =>
      statements &&
      new Map(
        statements.map((statement) => [
          statement.asOf,
          statementWords(statement, assistant),
        ]),
      ),
    [statements, assistant],
  )
}

/** The question before a statement goes, with its lines and their value. */
export function RemoveStatementDialog({
  accountId,
  asOf,
  open,
  onOpenChange,
  onRemoved,
}: {
  accountId: string
  asOf: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onRemoved: () => void
}) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => removeStatement(accountId, asOf),
    onSuccess: async () => {
      toast.success(`Relevé du ${formatCalendarDate(asOf)} supprimé`)
      onRemoved()
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Relevé pas supprimé, réessayez'),
  })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Supprimer le relevé du ${formatCalendarDate(asOf)} ?`}
      description="Ses lignes et la valeur qu’elles donnaient seront retirées ; les valeurs saisies restent."
      confirmLabel="Supprimer"
      variant="danger"
      loading={remove.isPending}
      onConfirm={() => remove.mutate()}
    />
  )
}
