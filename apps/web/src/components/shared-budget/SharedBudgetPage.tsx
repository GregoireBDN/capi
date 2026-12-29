import { Button, ConfirmDialog, EmptyState, Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { HourglassIcon, PlusIcon, UsersIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { currentMonth } from '@capi/shared/calendar'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'
import { PageHeader, PageTile } from '#/components/app-shell'
import { LoadError } from '#/components/errors'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import { ROUTES } from '#/lib/routes'
import { SharedBudgetView } from './SharedBudgetView'
import { useSharedLinePanels } from './SharedLinePanels'
import {
  afterSharedBudgetChanged,
  leaveSharedBudget,
  sharedBudgetErrorMessage,
  sharedBudgetSearch,
  sharedBudgetsQuery,
  sharedMonthQuery,
} from './queries'

/**
 * A shared budget as a page (#1267, a panel until then): « Avec … » with the
 * way back to Budget and its month under the title, what is left for both
 * with the two-colour bar, each one's total, every line; adding a line and
 * leaving. A line opens its panel.
 */
export function SharedBudgetPage({
  budgetId,
  month: monthParam,
  onMonthChange,
}: {
  budgetId: string
  /** `YYYY-MM`; absent, the current month. */
  month?: string
  onMonthChange: (month: string | undefined) => void
}) {
  const today = currentMonth()
  const month = monthParam ?? today
  const list = useQuery(sharedBudgetsQuery)
  const data = useQuery(sharedMonthQuery(budgetId, month))
  const budget = sharedBudgetsShown(list.data).find((b) => b.id === budgetId)
  const { openLine, addLine, panels } = useSharedLinePanels({
    budgetId,
    month,
    data: data.data,
  })
  const back = {
    label: 'Budget',
    to: ROUTES.budget,
    search: sharedBudgetSearch(month),
  } as const
  const toBudget = (
    <Button asChild size="lg">
      <Link to={ROUTES.budget} search={sharedBudgetSearch(month)}>
        Budget
      </Link>
    </Button>
  )
  const name = budget?.partnerName ?? data.data?.partnerName
  const header = (
    <PageHeader
      title={name ? `Avec ${name}` : 'Budget commun'}
      back={back}
      leading={<PageTile icon={<UsersIcon />} back />}
      description={
        <MonthTitleLabel
          month={month}
          onMonthChange={(next) =>
            onMonthChange(next === today ? undefined : next)
          }
        />
      }
      trailing={
        <MonthTitleKeys
          month={month}
          onMonthChange={(next) =>
            onMonthChange(next === today ? undefined : next)
          }
        />
      }
    />
  )
  if (data.isError || (list.isSuccess && !budget)) {
    return (
      <div className="@container space-y-6">
        {header}
        {data.isError ? (
          <LoadError
            error={data.error}
            onRetry={() => data.refetch()}
            goneTitle="Budget commun introuvable"
            fallback={toBudget}
          />
        ) : (
          <EmptyState title="Budget commun introuvable" actions={toBudget} />
        )}
      </div>
    )
  }
  return (
    <div className="@container space-y-6">
      {header}
      {budget?.state === 'waiting' && (
        <p className="text-muted-foreground flex items-center gap-1.5 px-1 text-sm">
          <HourglassIcon aria-hidden className="size-4" />
          En attente de {budget.partnerName}
        </p>
      )}
      {data.isPending ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <SharedBudgetView
          data={data.data}
          onOpenLine={openLine}
          onAddLine={addLine}
        />
      )}
      {data.isSuccess && (
        <div className="flex flex-col items-stretch gap-2 pt-2 sm:items-start">
          {data.data.lines.length > 0 && (
            <Button
              outline
              variant="secondary"
              iconStart={<PlusIcon />}
              onClick={addLine}
            >
              Ajouter une ligne
            </Button>
          )}
          <LeaveKey budgetId={budgetId} partnerName={data.data.partnerName} />
        </div>
      )}
      {panels}
    </div>
  )
}

/** « Quitter le budget commun », asked once, then back to Budget. */
function LeaveKey({
  budgetId,
  partnerName,
}: {
  budgetId: string
  partnerName: string
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const leave = useMutation({
    mutationFn: () => leaveSharedBudget(budgetId),
    onSuccess: async () => {
      setLeaving(false)
      await navigate({ to: ROUTES.budget })
      await afterSharedBudgetChanged(queryClient)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  return (
    <>
      <Button
        variant="secondary"
        className="text-primary"
        onClick={() => setLeaving(true)}
      >
        Quitter le budget commun
      </Button>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Quitter le budget commun ?"
        description={`Vos données restent à vous. L’historique reste à ${partnerName}.`}
        confirmLabel="Quitter"
        variant="danger"
        loading={leave.isPending}
        onConfirm={() => leave.mutate()}
      />
    </>
  )
}
