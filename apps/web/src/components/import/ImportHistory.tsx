import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  PANEL_CLOSE,
  Card,
  CardContent,
  ConfirmDialog,
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@capi/ui'
import { FileCheckIcon, HourglassIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { importsControllerFindOne, importsControllerRemove } from '#/api'
import type { AccountDto, ImportDetailDto, ImportSummaryDto } from '#/api'
import { currentDay } from '#/lib/calendar'
import { importKeys, importsQuery, unwrap } from './api'
import { genericErrorMessage } from './errors'
import { formatShortPeriod, plural, undoDescription } from './format'
import { coverageMonths } from './import-coverage'
import { MonthStrip } from './MonthStrip'

import {
  AccountHeader,
  AccountIcon,
  ImportAccountCard,
  LastImport,
} from './ImportAccountRow'
import type { AccountImports } from './ImportAccountRow'

interface ImportHistoryProps {
  /** The bank accounts, one card each (#540). */
  accounts: readonly AccountDto[]
  /** Reopens a pending import's preview. */
  onResume: (detail: ImportDetailDto) => void
  /** Id of the import currently previewed, whose actions are hidden. */
  activeId?: string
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

/** Above this width (16px pixels, as Tailwind's `lg`), every account is open. */
const WIDE_QUERY = '(min-width: 1024px)'

/**
 * Whether the screen is a computer's (#540, the owner's « Tout ouvert »):
 * false until mounted, so the server and a phone render the cards.
 */
function useWideScreen(): boolean {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY)
    const onChange = () => setWide(query.matches)
    onChange()
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return wide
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
  const wide = useWideScreen()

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
      {wide ? (
        <ul className="space-y-4">
          {groups.map((group) => (
            <li
              key={group.id}
              aria-label={group.name}
              className="glass-card rounded-card space-y-4 px-5 py-4"
            >
              <AccountHeader group={group} today={today} activeId={activeId} />
              <ImportsBody
                group={group}
                today={today}
                activeId={activeId}
                busyId={busyId}
                limit={4}
                onUndo={(item) => prepareUndo.mutate(item)}
                onDiscard={(item) => remove.mutate(item)}
                onResume={(item) => resume.mutate(item)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.id}>
              <ImportAccountCard
                group={group}
                today={today}
                activeId={activeId}
                onOpen={() => setOpenId(group.id)}
              />
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={!wide && opened !== undefined}
        onOpenChange={(open) => {
          if (!open) setOpenId(null)
        }}
      >
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-h-[90svh] w-full max-w-2xl rounded-t-xl"
        >
          {opened && (
            <>
              <SheetHeader className="bg-glass-chrome shadow-glass-chrome relative z-10 shrink-0 flex-row items-center gap-3 rounded-t-xl pr-3 pb-3">
                <AccountIcon type={opened.type} />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="truncate">{opened.name}</SheetTitle>
                  <LastImport group={opened} today={today} />
                </div>
                <SheetClose asChild>
                  <Button
                    iconOnly
                    variant="secondary"
                    aria-label="Fermer"
                    className={PANEL_CLOSE}
                  >
                    <XIcon />
                  </Button>
                </SheetClose>
              </SheetHeader>
              <div className="-mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">
                <ImportsBody
                  group={opened}
                  months={false}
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
              </div>
            </>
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

interface ImportsBodyProps {
  group: AccountImports
  today: string
  activeId?: string
  busyId?: string
  /** Imports shown before « Voir les N autres » (all when absent). */
  limit?: number
  /** Whether to show the months (the phone's card shows them already). */
  months?: boolean
  onUndo: (item: ImportSummaryDto) => void
  onDiscard: (item: ImportSummaryDto) => void
  onResume: (item: ImportSummaryDto) => void
}

/**
 * An account's months, then each import with « Annuler »: in its sheet on a
 * phone, open in its card on a computer.
 */
function ImportsBody({
  group,
  today,
  activeId,
  busyId,
  limit,
  months = true,
  onUndo,
  onDiscard,
  onResume,
}: ImportsBodyProps) {
  const [all, setAll] = useState(false)
  const committed = group.imports.filter((i) => i.status === 'committed')
  const pending = group.imports.filter(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
  const thisYear = today.slice(0, 4)
  const shown = limit && !all ? committed.slice(0, limit) : committed
  const hidden = committed.length - shown.length
  return (
    <div className="space-y-4">
      {months && <MonthStrip months={coverageMonths(group.imports, today)} />}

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
        <ul className="space-y-2">
          {shown.map((item) => (
            <li
              key={item.id}
              aria-label={`Import ${item.fileName}`}
              className="glass-card rounded-control flex items-center gap-2.5 py-1.5 pr-1 pl-2"
            >
              <span
                aria-hidden
                className="bg-success/15 text-success-foreground dark:text-success grid size-8 shrink-0 place-items-center rounded-full"
              >
                <FileCheckIcon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-medium">
                  {formatShortPeriod(
                    item.periodStart,
                    item.periodEnd,
                    thisYear,
                  )}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  +{item.counts.inserted}
                </span>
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
      {hidden > 0 && (
        <Button
          size="sm"
          variant="secondary"
          ghost
          onClick={() => setAll(true)}
        >
          {hidden === 1 ? 'Voir l’autre import' : `Voir les ${hidden} autres`}
        </Button>
      )}
    </div>
  )
}
