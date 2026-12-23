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
import { toast } from 'sonner'
import type {
  AcknowledgeableStep,
  MonthCloseDto,
  UpdateMonthCloseDto,
} from '#/api/types.gen'
import { AskCard } from '#/components/access'
import { useNavigate } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import { MoneyFlowLink } from '#/components/money-flow'
import { formatMonth } from '@capi/shared/calendar'
import { useModules } from '#/lib/modules'
import { LoadError } from '#/components/errors'
import { MonthBudget, TopCategories } from './MonthAnswer'
import { SavingsGap } from './SavingsGap'
import { useFixesLeft, MonthFixes } from './MonthFixes'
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

/** « 2026-10 » → « octobre ». */
const monthName = (month: string) =>
  formatMonth(month)
    .toLowerCase()
    .replace(/\s\d{4}$/, '')

type PageSheet = 'report' | 'changes' | null

/**
 * « Bilan du mois » (#541, the owner's « La réponse d'abord »): the month's
 * answer first (saved, income and expenses, the budget), then only what is
 * left to fix as round icons opening their sheet, the largest categories,
 * and « Clôturer » (one tap when nothing is left) or « Rouvrir ». One column
 * on every screen.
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
      toast.success('Mois clôturé.')
    },
    onError: (error) => toast.error(monthCloseErrorMessage(error)),
  })
  const reopen = useMutation({
    mutationFn: () => reopenMonth(month),
    onSuccess: (data) => {
      store(data)
      toast.success('Mois rouvert.')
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
    <div className="@container mx-auto max-w-2xl space-y-4 pb-4">
      {/* The same head as Budget and Opérations (the owner, 2026-12-18):
          the menu's icon on a blue tile with its « ‹ » back to the menu,
          the month under the title, ‹ › at the end. The year is in the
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
        trailing={
          <MonthTitleKeys month={month} onMonthChange={onMonthChange} />
        }
      />

      {review.isPending && <PageSkeleton />}

      {review.isError && (
        <LoadError error={review.error} onRetry={() => review.refetch()} />
      )}

      {data && report && (
        <>
          <SavingsGap
            report={report}
            closed={data.status === 'closed'}
            period={data.period}
          />
          {/* The assistant, one wide card (owner's « C · Pleine
              largeur », 2026-12-18), under the answer. */}
          <AskCard phrase="month-review" context={{ month }} />
          <MonthBudget report={report} />

          {data.status === 'open' ? (
            <MonthFixes
              fixes={fixes}
              integrity={integrityState}
              review={data}
              saving={update.isPending}
              onAcknowledge={acknowledge}
            />
          ) : (
            data.changes.length > 0 && (
              <Button
                variant="warning"
                outline
                className="w-full"
                iconStart={<TriangleAlertIcon />}
                onClick={() => setSheet('changes')}
              >
                Modifié depuis la clôture
              </Button>
            )
          )}

          <TopCategories
            report={report}
            month={month}
            onShowAll={() => setSheet('report')}
          />
          <MoneyFlowLink month={month} />
          <SharedBudgetsCardIfOn month={month} />
          <MonthNote review={data} onSaved={store} />

          <div
            data-sticky-bottom-bar
            className="glass-panel short-screen:py-2 rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex items-center gap-2 p-2"
          >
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
                {!data.closable
                  ? 'Mois pas terminé'
                  : left === 0
                    ? `Clôturer ${monthName(data.month)}`
                    : 'Clôturer'}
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
            variant="warning"
            title="Clôturer quand même ?"
            description={`Il reste ${left} chose${left > 1 ? 's' : ''} à régler. Le rapport sera figé tel quel ; vous pourrez rouvrir le mois.`}
            confirmLabel="Clôturer"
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
