import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@capi/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  FileTextIcon,
  HourglassIcon,
  LandmarkIcon,
  PiggyBankIcon,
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
import { MonthDots, MonthStrip } from './MonthStrip'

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
  // The account whose imports are open in the sheet.
  const [openId, setOpenId] = useState<string | null>(null)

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

  const busyId = remove.isPending
    ? remove.variables.id
    : resume.isPending
      ? resume.variables.id
      : undefined
  const opened = groups.find((g) => g.id === openId)

  return (
    <section aria-label="Imports par compte">
      <Card className="py-0">
        <CardContent className="divide-border divide-y px-0">
          {groups.map((group) => (
            <AccountRow
              key={group.id}
              group={group}
              today={today}
              activeId={activeId}
              onOpen={() => setOpenId(group.id)}
            />
          ))}
        </CardContent>
      </Card>

      <Sheet
        open={opened !== undefined}
        onOpenChange={(open) => {
          if (!open) setOpenId(null)
        }}
      >
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-t-xl"
        >
          {opened && (
            <AccountImports
              group={opened}
              today={today}
              activeId={activeId}
              busyId={busyId}
              onUndo={(item) => prepareUndo.mutate(item)}
              onDiscard={(item) => remove.mutate(item)}
              onResume={(item) => {
                setOpenId(null)
                resume.mutate(item)
              }}
            />
          )}
        </SheetContent>
      </Sheet>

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

function lastDay(item: ImportSummaryDto, thisYear: string): string {
  return formatShortDay(
    currentDay(new Date(item.committedAt ?? item.createdAt)),
    thisYear,
  )
}

interface AccountRowProps {
  group: AccountImports
  today: string
  activeId?: string
  onOpen: () => void
}

/**
 * One account of the list (#540, the owner's « Une ligne par compte »):
 * icon, name, ✓ and the day of the last import (an hourglass while one
 * waits), its 12 months; the row opens its imports.
 */
function AccountRow({ group, today, activeId, onOpen }: AccountRowProps) {
  const last = group.imports.find((i) => i.status === 'committed')
  const waiting = group.imports.some(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
  const Icon = group.type === 'savings' ? PiggyBankIcon : LandmarkIcon
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={group.name}
      className="hover:bg-muted/40 flex w-full items-center gap-3 px-4 py-3 text-left transition-colors first:rounded-t-[inherit] last:rounded-b-[inherit]"
    >
      <span
        aria-hidden
        className="bg-muted hidden size-9 shrink-0 place-items-center rounded-full min-[400px]:grid"
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{group.name}</span>
          <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs whitespace-nowrap">
            {waiting ? (
              <HourglassIcon
                aria-label="Aperçu en attente"
                className="text-warning-foreground dark:text-warning size-3.5"
              />
            ) : (
              last && (
                <CheckIcon
                  aria-label="Dernier import"
                  className="text-success-foreground dark:text-success size-3.5"
                />
              )
            )}
            <span className="hidden min-[360px]:inline">
              {last ? lastDay(last, today.slice(0, 4)) : !waiting && 'Aucun'}
            </span>
          </span>
        </span>
        <MonthDots months={coverageMonths(group.imports, today)} />
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </button>
  )
}

interface AccountImportsProps {
  group: AccountImports
  today: string
  activeId?: string
  busyId?: string
  onUndo: (item: ImportSummaryDto) => void
  onDiscard: (item: ImportSummaryDto) => void
  onResume: (item: ImportSummaryDto) => void
}

/** The sheet of an account: its months, then each import with « Annuler ». */
function AccountImports({
  group,
  today,
  activeId,
  busyId,
  onUndo,
  onDiscard,
  onResume,
}: AccountImportsProps) {
  const committed = group.imports.filter((i) => i.status === 'committed')
  const pending = group.imports.filter(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
  const thisYear = today.slice(0, 4)
  const last = committed.at(0)
  return (
    <>
      <SheetHeader>
        <SheetTitle>{group.name}</SheetTitle>
        <SheetDescription className={last ? undefined : 'sr-only'}>
          {last
            ? `Dernier import le ${lastDay(last, thisYear)}`
            : 'Les imports de ce compte'}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6">
        <MonthStrip months={coverageMonths(group.imports, today)} />

        {pending.map((item) => (
          <div
            key={item.id}
            role="group"
            aria-label={`Aperçu en attente ${item.fileName}`}
            className="bg-warning/15 rounded-control flex items-center gap-2 py-1 pr-1 pl-3 text-sm"
          >
            <HourglassIcon
              aria-hidden
              className="text-warning-foreground dark:text-warning size-4 shrink-0"
            />
            <span className="min-w-0 flex-1 truncate font-medium">
              En attente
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

        {committed.length === 0 && pending.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucun import.</p>
        ) : (
          <ul className="divide-border divide-y">
            {committed.map((item) => (
              <li
                key={item.id}
                aria-label={`Import ${item.fileName}`}
                className="flex items-center gap-2 py-1"
              >
                <FileTextIcon
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {formatShortPeriod(
                    item.periodStart,
                    item.periodEnd,
                    thisYear,
                  )}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  +{item.counts.inserted}
                </span>
                <Button
                  size="sm"
                  variant="danger"
                  ghost
                  aria-label={`Annuler l’import ${item.fileName}`}
                  disabled={busyId === item.id}
                  onClick={() => onUndo(item)}
                >
                  Annuler
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
