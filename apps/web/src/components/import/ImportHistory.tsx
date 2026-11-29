import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  cn,
  Skeleton,
} from '@capi/ui'
import {
  CheckIcon,
  HourglassIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LandmarkIcon,
  PiggyBankIcon,
  RotateCcwIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { importsControllerFindOne, importsControllerRemove } from '#/api'
import type { AccountDto, ImportDetailDto, ImportSummaryDto } from '#/api'
import { currentDay } from '#/lib/calendar'
import { importKeys, importsQuery, unwrap } from './api'
import { genericErrorMessage } from './errors'
import {
  formatShortDay,
  formatShortPeriod,
  plural,
  undoDescription,
} from './format'
import { coverageMonths } from './import-coverage'
import { MonthStrip } from './MonthStrip'

interface ImportHistoryProps {
  /** The bank accounts, one card each (#540). */
  accounts: readonly AccountDto[]
  /** Reopens a pending import's preview. */
  onResume: (detail: ImportDetailDto) => void
  /** Id of the import currently previewed, whose actions are hidden. */
  activeId?: string
}

interface AccountImports {
  id: string
  name: string
  type: string
  institution: string | null
  imports: ImportSummaryDto[]
}

/**
 * Each bank account's imports, grouped, plus any other account an import
 * went to (an archived one): one card each, newest import first.
 */
function groupByAccount(
  accounts: readonly AccountDto[],
  imports: readonly ImportSummaryDto[],
): AccountImports[] {
  const groups = new Map<string, AccountImports>(
    accounts.map((a) => [
      a.id,
      {
        id: a.id,
        name: a.name,
        type: a.type,
        institution: a.institution,
        imports: [],
      },
    ]),
  )
  for (const item of imports) {
    let group = groups.get(item.accountId)
    if (!group) {
      group = {
        id: item.accountId,
        name: item.accountName,
        type: 'checking',
        institution: null,
        imports: [],
      }
      groups.set(item.accountId, group)
    }
    group.imports.push(item)
  }
  const at = (item: ImportSummaryDto) => item.committedAt ?? item.createdAt
  for (const group of groups.values()) {
    group.imports.sort((a, b) => at(b).localeCompare(at(a)))
  }
  return [...groups.values()]
}

export function ImportHistory({
  accounts,
  onResume,
  activeId,
}: ImportHistoryProps) {
  const queryClient = useQueryClient()
  const history = useQuery(importsQuery)
  // The detail of the import to undo: it counts what undoing loses (#371).
  const [toUndo, setToUndo] = useState<ImportDetailDto | null>(null)

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: importKeys.imports }),
      queryClient.invalidateQueries({ queryKey: importKeys.accounts }),
    ])

  const remove = useMutation({
    mutationFn: (item: ImportSummaryDto) =>
      unwrap(
        importsControllerRemove({
          path: { id: item.id },
          throwOnError: false,
        }),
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
    mutationFn: (item: ImportSummaryDto) =>
      unwrap(
        importsControllerFindOne({
          path: { id: item.id },
          throwOnError: false,
        }),
      ),
    onSuccess: (detail) => setToUndo(detail),
    onError: async (error) => {
      toast.error(genericErrorMessage(error))
      await refresh()
    },
  })

  const resume = useMutation({
    mutationFn: (item: ImportSummaryDto) =>
      unwrap(
        importsControllerFindOne({
          path: { id: item.id },
          throwOnError: false,
        }),
      ),
    onSuccess: (detail) => {
      if (detail.status === 'pending' && detail.preview) onResume(detail)
      else void refresh()
    },
    onError: async (error) => {
      toast.error(genericErrorMessage(error))
      await refresh()
    },
  })

  if (history.isPending) {
    return (
      <div className="space-y-3" aria-label="Chargement de l’historique">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    )
  }
  if (history.isError) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-destructive">
            {genericErrorMessage(history.error)}
          </p>
          <Button
            size="sm"
            variant="secondary"
            outline
            onClick={() => void history.refetch()}
          >
            Réessayer
          </Button>
        </CardContent>
      </Card>
    )
  }

  const today = currentDay()
  const groups = groupByAccount(accounts, history.data)

  return (
    <section
      aria-label="Imports par compte"
      className="grid items-start gap-3 md:grid-cols-2"
    >
      {groups.map((group) => (
        <AccountCard
          key={group.id}
          group={group}
          today={today}
          activeId={activeId}
          busyId={
            remove.isPending
              ? remove.variables.id
              : resume.isPending
                ? resume.variables.id
                : undefined
          }
          onUndo={(item) => prepareUndo.mutate(item)}
          onDiscard={(item) => remove.mutate(item)}
          onResume={(item) => resume.mutate(item)}
        />
      ))}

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
    </section>
  )
}

interface AccountCardProps {
  group: AccountImports
  today: string
  activeId?: string
  busyId?: string
  onUndo: (item: ImportSummaryDto) => void
  onDiscard: (item: ImportSummaryDto) => void
  onResume: (item: ImportSummaryDto) => void
}

function AccountCard({
  group,
  today,
  activeId,
  busyId,
  onUndo,
  onDiscard,
  onResume,
}: AccountCardProps) {
  const committed = group.imports.filter((i) => i.status === 'committed')
  const pending = group.imports.filter(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
  // Which import the card shows, newest first: the strip highlights its months.
  const [index, setIndex] = useState(0)
  const shown = committed.at(Math.min(index, committed.length - 1))
  const months = coverageMonths(group.imports, today)
  const thisYear = today.slice(0, 4)
  const last = committed.at(0)
  const Icon = group.type === 'savings' ? PiggyBankIcon : LandmarkIcon

  return (
    <Card role="group" aria-label={group.name}>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="bg-muted grid size-9 shrink-0 place-items-center rounded-full"
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{group.name}</p>
            <p className="text-muted-foreground flex items-center gap-1 text-xs whitespace-nowrap">
              {group.institution && (
                <span className="truncate">{group.institution}</span>
              )}
              {group.institution && last && <span aria-hidden>·</span>}
              {last && (
                <>
                  <CheckIcon
                    aria-label="Dernier import"
                    className="text-success-foreground dark:text-success size-3.5 shrink-0"
                  />
                  {formatShortDay(
                    currentDay(new Date(last.committedAt ?? last.createdAt)),
                    thisYear,
                  )}
                </>
              )}
            </p>
          </div>
        </div>

        <MonthStrip
          months={months}
          highlight={
            shown?.periodStart && shown.periodEnd
              ? [shown.periodStart.slice(0, 7), shown.periodEnd.slice(0, 7)]
              : undefined
          }
        />

        {shown && (
          <div className="bg-muted/40 rounded-control flex items-center gap-1 p-1">
            {committed.length > 1 && (
              <Button
                size="sm"
                iconOnly
                variant="secondary"
                ghost
                aria-label="Import plus récent"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeftIcon />
              </Button>
            )}
            <p
              className={cn(
                'min-w-0 flex-1 truncate text-center text-xs min-[360px]:text-sm',
                committed.length === 1 && 'pl-2',
              )}
              aria-label={`Import ${shown.fileName}`}
            >
              <span className="font-medium">
                {formatShortPeriod(
                  shown.periodStart,
                  shown.periodEnd,
                  thisYear,
                )}
              </span>
              <span className="text-muted-foreground hidden tabular-nums min-[400px]:inline">
                {' · +'}
                {shown.counts.inserted}
              </span>
            </p>
            {committed.length > 1 && (
              <Button
                size="sm"
                iconOnly
                variant="secondary"
                ghost
                aria-label="Import plus ancien"
                disabled={index >= committed.length - 1}
                onClick={() =>
                  setIndex((i) => Math.min(committed.length - 1, i + 1))
                }
              >
                <ChevronRightIcon />
              </Button>
            )}
            <Button
              size="sm"
              iconOnly
              variant="danger"
              ghost
              aria-label={`Annuler l’import ${shown.fileName}`}
              disabled={busyId === shown.id}
              onClick={() => onUndo(shown)}
            >
              <RotateCcwIcon />
            </Button>
          </div>
        )}

        {pending.map((item) => (
          <div
            key={item.id}
            role="group"
            aria-label={`Aperçu en attente ${item.fileName}`}
            className="bg-warning/15 rounded-control flex items-center gap-1 py-1 pr-1 pl-3 text-sm"
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
              <HourglassIcon className="text-warning-foreground dark:text-warning size-4 shrink-0" />
              <span className="sr-only min-[400px]:not-sr-only">
                En attente
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              outline
              loading={busyId === item.id}
              onClick={() => onResume(item)}
            >
              Reprendre
            </Button>
            <Button
              size="sm"
              iconOnly
              variant="secondary"
              ghost
              aria-label="Supprimer l’aperçu"
              disabled={busyId === item.id}
              onClick={() => onDiscard(item)}
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
