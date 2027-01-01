import { QUESTIONS } from '@capi/shared/questions'
import { SharedBudgetsCardIfOn } from '#/components/shared-budget'
import {
  Button,
  ConfirmDialog,
  Sheet,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  LockIcon,
  LockOpenIcon,
  NotebookPenIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  AcknowledgeableStep,
  MonthCloseDto,
  UpdateMonthCloseDto,
} from '#/api/types.gen'
import { AskDisc } from '#/components/access'
import { useNavigate } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { MonthTitleLabel } from '#/components/month'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import { closeKey } from '@capi/shared/month-review'
import { useModules } from '#/lib/modules'
import { LoadError } from '#/components/errors'
import { FixesPill, useFixesLeft } from './MonthFixes'
import { MonthBudget } from './MonthBudget'
import { MonthInvestments } from './MonthInvestments'
import { MonthSpending } from './MonthSpending'
import { ClosedBadge, MonthTop } from './MonthTop'
import { Changes, MonthReport } from './MonthReport'
import { MonthNote } from './MonthNote'
import { dropDraft, monthWrites, noteToClose } from './month-note'
import {
  closeMonth,
  integrityQuery,
  monthCloseErrorMessage,
  monthCloseKeys,
  monthCloseQuery,
  reopenMonth,
  updateMonthClose,
} from './queries'

interface MonthClosePageProps {
  month: string
  onMonthChange: (month: string) => void
}

function PageSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  )
}

type PageSheet = 'report' | 'changes' | null

/**
 * « Bilan du mois » (#541, redrawn by #1900, the owner: « faut moins que ça
 * soit extravagant »): what the month set aside and its thick bar, the steps
 * left behind one pill, then plain white lists (the spending beside the
 * month before, the estimated investments), the budget, the note, and
 * « Clôturer » (one tap when nothing is left) or « Rouvrir ». One blue, one
 * column on every screen.
 */
export function MonthClosePage({ month, onMonthChange }: MonthClosePageProps) {
  const queryClient = useQueryClient()
  const review = useQuery(monthCloseQuery(month))
  // A step of its own (#427), left to fix once its checks found something.
  const integrity = useQuery(integrityQuery(month))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sheet, setSheet] = useState<PageSheet>(null)
  const isMobile = useIsMobile()

  const store = (data: MonthCloseDto) => {
    queryClient.setQueryData(monthCloseKeys.month(data.month), data)
    void queryClient.invalidateQueries({ queryKey: monthCloseKeys.closed })
  }

  const update = useMutation({
    mutationFn: (body: UpdateMonthCloseDto) => updateMonthClose(month, body),
    onSuccess: store,
    onError: (error) => toast.error(monthCloseErrorMessage(error)),
  })
  const close = useMutation({
    ...monthWrites(month),
    mutationFn: () => closeMonth(month, noteToClose(queryClient, month)),
    onSuccess: (data) => {
      dropDraft(queryClient, data.month)
      store(data)
      setConfirmOpen(false)
      toast.success('Mois clôturé')
    },
    onError: (error) => toast.error(monthCloseErrorMessage(error)),
  })
  const reopen = useMutation({
    mutationFn: () => reopenMonth(month),
    onSuccess: (data) => {
      store(data)
      toast.success('Mois rouvert')
    },
    onError: (error) => toast.error(monthCloseErrorMessage(error)),
  })

  const data = review.data
  const acknowledge = (step: AcknowledgeableStep, seen: boolean) => {
    if (!data) return
    const others = data.acknowledged.filter((s) => s !== step)
    update.mutate({ acknowledged: seen ? [...others, step] : others })
  }

  const integrityState = {
    data: integrity.data,
    isPending: integrity.isPending,
    isError: integrity.isError,
    refetch: () => void integrity.refetch(),
  }
  const fixes = useFixesLeft(data, integrityState)
  const left = fixes.length
  const report = data ? (data.closedReport ?? data.report) : null
  const yearEntry = useYearEntry()

  return (
    <div className="@container space-y-4 pb-4">
      {/* The same head as Budget and Opérations (the owner, 2026-12-18):
          the menu's icon on a blue tile with its « ‹ » back to the menu,
          the month under the title. The year is in the
          month's picker, « Toute l’année » (owner's « A », 2026-12-18). */}
      <PageHeader
        title="Bilan"
        {...menuPageLead(<NotebookPenIcon />)}
        description={
          <MonthTitleLabel
            month={month}
            onMonthChange={onMonthChange}
            wholeYear={yearEntry}
          />
        }
        trailing={<AskDisc phrase="month-review" context={{ month }} />}
      />

      {review.isPending && <PageSkeleton />}

      {review.isError && (
        <LoadError error={review.error} onRetry={() => review.refetch()} />
      )}

      {data && report && (
        <>
          <MonthTop
            report={report}
            period={data.period}
            state={
              data.status === 'closed' ? (
                <ClosedBadge />
              ) : (
                <FixesPill
                  fixes={fixes}
                  integrity={integrityState}
                  review={data}
                  saving={update.isPending}
                  onAcknowledge={acknowledge}
                />
              )
            }
          />
          {data.status === 'closed' && data.changes.length > 0 && (
            <Button
              variant="warning"
              outline
              className="w-full"
              iconStart={<TriangleAlertIcon />}
              onClick={() => setSheet('changes')}
            >
              Modifié depuis la clôture
            </Button>
          )}
          <MonthSpending
            report={report}
            period={data.period}
            onShowAll={() => setSheet('report')}
          />
          <MonthInvestments review={data} />
          <MonthBudget report={report} />
          <SharedBudgetsCardIfOn month={month} />
          <MonthNote review={data} onSaved={store} />

          {/* The key alone, last on the page, as in the app (#1550). */}
          <div className="flex">
            {data.status === 'closed' ? (
              <Button
                variant="secondary"
                className="min-h-12 flex-1"
                iconStart={<LockOpenIcon />}
                loading={reopen.isPending}
                onClick={() => reopen.mutate()}
              >
                Rouvrir
              </Button>
            ) : (
              <Button
                variant={left === 0 && data.closable ? 'primary' : 'secondary'}
                className="min-h-12 flex-1"
                iconStart={<LockIcon />}
                disabled={!data.closable}
                loading={close.isPending}
                onClick={() =>
                  left === 0 ? close.mutate() : setConfirmOpen(true)
                }
              >
                {closeKey(data, left).label}
              </Button>
            )}
          </div>

          <Sheet
            open={sheet !== null}
            onOpenChange={(open) => !open && setSheet(null)}
          >
            <SheetContent side={editorSide(isMobile)} className="gap-0">
              {sheet === 'report' && (
                <>
                  <EditorHeader title="Rapport du mois" />
                  <SheetScroll className="px-4 pt-2 pb-6">
                    <MonthReport review={data} />
                  </SheetScroll>
                </>
              )}
              {sheet === 'changes' && (
                <>
                  <EditorHeader title="Modifié depuis la clôture" />
                  <SheetScroll className="px-4 pt-2 pb-6">
                    <Changes changes={data.changes} />
                  </SheetScroll>
                </>
              )}
            </SheetContent>
          </Sheet>

          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            onConfirm={() => close.mutate()}
            loading={close.isPending}
            question={QUESTIONS.closeMonth(left)}
          />
        </>
      )}
    </div>
  )
}

/** « Toute l’année » in the month's picker, while the year's page is on. */
function useYearEntry() {
  const isOn = useModules()
  const navigate = useNavigate()
  if (!isOn('year-review')) return undefined
  return {
    selected: false,
    onSelect: (year: number) =>
      void navigate({ to: ROUTES.yearReview, search: { year } }),
  }
}
