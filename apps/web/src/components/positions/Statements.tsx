import { Button, ConfirmDialog } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileTextIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { PositionsDto } from '#/api/types.gen'
import { formatCalendarDate } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import type { AccountDetail } from '#/components/account-core'
import { currentDay } from '@capi/shared/calendar'
import {
  afterPositionsChanged,
  positionsQuery,
  removeStatement,
} from './queries'
import { StatementSource } from './StatementSource'

/** The statements the lines come from, newest first, each deletable. */
function StatementsList({
  accountId,
  data,
  writable,
}: {
  accountId: string
  data: PositionsDto
  writable: boolean
}) {
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: (asOf: string) => removeStatement(accountId, asOf),
    onSuccess: async (_data, asOf) => {
      toast.success(`Relevé du ${formatCalendarDate(asOf)} supprimé`)
      setDeleting(null)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Impossible de supprimer ce relevé.'),
  })
  return (
    <div>
      <ul className="space-y-1" aria-label="Relevés de portefeuille">
        {data.statements.map((statement) => (
          <li
            key={statement.asOf}
            className="flex min-h-11 items-center gap-3 py-1.5 text-sm"
          >
            <FileTextIcon
              aria-hidden
              className="text-muted-foreground size-4 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {formatCalendarDate(statement.asOf)}
              </span>
              <span className="text-muted-foreground block text-xs">
                {statement.lineCount} ligne{statement.lineCount > 1 ? 's' : ''}
                {' · '}
                <StatementSource source={statement.source} />
              </span>
            </span>
            {writable && (
              <Button
                ghost
                size="sm"
                variant="secondary"
                iconOnly
                aria-label={`Supprimer le relevé du ${formatCalendarDate(statement.asOf)}`}
                onClick={() => setDeleting(statement.asOf)}
              >
                <Trash2Icon />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
        title={
          deleting
            ? `Supprimer le relevé du ${formatCalendarDate(deleting)} ?`
            : ''
        }
        description="Ses lignes et la valeur qu’elles donnaient seront retirées ; les valeurs saisies restent."
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </div>
  )
}

/**
 * The statements of a PEA or a compte-titres (#413, #414), the whole account
 * on each day: a row of « Plus
 * d’informations » (#447), absent while there is none.
 */
export function useStatementsDetail({
  accountId,
  writable,
  enabled,
}: {
  accountId: string
  writable: boolean
  enabled: boolean
}): AccountDetail | null {
  const positions = useQuery({ ...positionsQuery(accountId), enabled })
  const data = positions.data
  if (!enabled || !data || data.statements.length === 0) return null
  const latest = data.statements[0].asOf
  return {
    id: 'statements',
    icon: FileTextIcon,
    label: 'Relevés de portefeuille',
    summary: `${data.statements.length} · au ${formatShortDay(latest, currentDay().slice(0, 4))}`,
    description: 'Ce que contenait le compte à chaque relevé.',
    content: (
      <StatementsList accountId={accountId} data={data} writable={writable} />
    ),
  }
}
