import { maskAmount } from '@capi/ui/lib/discreet'
import { AnswerFigure, Button, cn, EmptyState, Skeleton } from '@capi/ui'
import {
  ArrowLeftRightIcon,
  CircleCheckIcon,
  FileUpIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type {
  AccountDto,
  AccountMonthFlowsDto,
  BalanceHistoryDto,
} from '#/api/types.gen'
import { FlowBar } from '#/components/shared'
import { useState } from 'react'
import { BalanceCurve, monthEndPoints } from './BalanceCurve'
import { formatMonth } from '#/lib/calendar'
import { formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { daysBetween, isOutOfDate } from '#/components/dates'
import { formatAge } from './labels'

export function BalanceCard({
  account,
  writable,
  today,
  history,
  flows,
  loading,
  onImport,
  onAddTransaction,
}: {
  account: AccountDto
  writable: boolean
  today: string
  history: BalanceHistoryDto | undefined
  flows: AccountMonthFlowsDto | undefined
  loading: boolean
  onImport: () => void
  onAddTransaction: () => void
}) {
  const year = today.slice(0, 4)
  const empty = account.balanceDate === null && history?.to === null
  // Touching the curve shows that month end in the big figure.
  const [active, setActive] = useState<number | null>(null)
  const points = monthEndPoints(history, year)
  const touched = active === null ? undefined : points[active]

  // On the page, never in a card (E, « Sans cartes en haut », #1093).
  return (
    <section
      className="@container min-w-0 space-y-4"
      aria-labelledby="account-balance-title"
    >
      <h2 id="account-balance-title" className="sr-only">
        Solde
      </h2>
      {empty ? (
        <EmptyState
          icon={<ArrowLeftRightIcon />}
          title="Pas encore d’opération"
          actions={
            writable && (
              <>
                <Button iconStart={<FileUpIcon />} onClick={onImport}>
                  Importer un relevé
                </Button>
                <Button
                  ghost
                  size="sm"
                  iconStart={<PlusIcon />}
                  onClick={onAddTransaction}
                >
                  Ajouter une opération
                </Button>
              </>
            )
          }
        />
      ) : (
        <>
          {/* The day it is up to beside the figure, the curve right under
              it (the owner, 2026-12-18: « le graphe plus collé aux gros
              chiffres », « le 8 décembre pas assez mis en avant »). */}
          <AnswerFigure
            label={touched ? touched.label : 'Solde'}
            aside={
              loading ? (
                <Skeleton className="h-8 w-24 rounded-full" />
              ) : (
                <UpToPill account={account} history={history} today={today} />
              )
            }
            value={
              touched
                ? formatCents(touched.cents)
                : account.balanceCents === null
                  ? '—'
                  : formatCents(account.balanceCents)
            }
          >
            {!loading && (
              <OutOfDate
                history={history}
                today={today}
                writable={writable}
                onImport={onImport}
              />
            )}
            <BalanceCurve
              points={points}
              active={active}
              onActive={setActive}
            />
          </AnswerFigure>
          {flows && flows.period.status !== 'empty' && (
            <MonthFlows flows={flows} />
          )}
        </>
      )}
    </section>
  )
}

/** A warning when the bank data stops before the previous month's end. */
function OutOfDate({
  history,
  today,
  writable,
  onImport,
}: {
  history: BalanceHistoryDto | undefined
  today: string
  writable: boolean
  onImport: () => void
}) {
  const year = today.slice(0, 4)
  const dataUntil = history?.dataUntil ?? null
  if (!isOutOfDate(dataUntil, today)) return null
  const imported =
    history?.lastImportOn != null
      ? formatAge(daysBetween(history.lastImportOn, today))
      : null
  return (
    <div
      role="status"
      className="bg-warning/10 space-y-2 rounded-lg p-3 text-sm"
    >
      <p className="text-warning-foreground dark:text-warning flex items-start gap-2 font-medium">
        <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {dataUntil === null
            ? 'Aucun relevé importé'
            : `Relevé à importer : les opérations s’arrêtent au ${formatShortDay(dataUntil, year)}`}
        </span>
      </p>
      {imported && (
        <p className="text-muted-foreground text-xs">
          Dernier import {imported}.
        </p>
      )}
      {writable && (
        <Button
          size="sm"
          className="w-full"
          iconStart={<FileUpIcon />}
          onClick={onImport}
        >
          Importer un relevé
        </Button>
      )}
    </div>
  )
}

/**
 * « ✓ 8 déc. », beside the figure: the last day the balance is known (the
 * bank data, or the statement period end when later). Not when out of
 * date: the warning under the figure says it.
 */
function UpToPill({
  account,
  history,
  today,
}: {
  account: AccountDto
  history: BalanceHistoryDto | undefined
  today: string
}) {
  const year = today.slice(0, 4)
  const dataUntil = history?.dataUntil ?? null
  const upTo =
    [account.balanceDate, dataUntil]
      .filter((day): day is string => day !== null)
      .sort()
      .at(-1) ?? null
  if (upTo === null || isOutOfDate(dataUntil, today)) return null
  const imported =
    history?.lastImportOn != null
      ? `importé ${formatAge(daysBetween(history.lastImportOn, today))}`
      : null
  const sentence = [`À jour au ${formatShortDay(upTo, year)}`, imported]
    .filter(Boolean)
    .join(' · ')
  return (
    <span
      title={sentence}
      className="bg-chart-delta-good/12 text-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap max-[360px]:gap-1 max-[360px]:px-2.5 max-[360px]:py-1 max-[360px]:text-xs"
    >
      <CircleCheckIcon
        aria-hidden
        className="text-chart-delta-good size-4 max-[360px]:size-3.5"
      />
      <span className="sr-only">{sentence}</span>
      <span aria-hidden>{formatShortDay(upTo, year)}</span>
    </span>
  )
}

/**
 * Money in and out of the month, transfers included, as the dashboard's
 * talking bar (the owner, 2026-12-18: « sans visuel, c'est dur à lire »):
 * the month and its change above it.
 */
function MonthFlows({ flows }: { flows: AccountMonthFlowsDto }) {
  const { period } = flows
  const month = formatMonth(period.month)
  return (
    <section aria-label={`Mouvements de ${month.toLowerCase()}`}>
      <h3 className="text-muted-foreground flex items-baseline justify-between gap-3 px-1 text-xs font-medium">
        {month}
        {flows.count > 0 && (
          <span
            className={cn(
              'text-sm font-semibold whitespace-nowrap tabular-nums',
              flows.netCents > 0 && 'text-chart-delta-good',
              flows.netCents < 0 && 'text-chart-delta-bad',
            )}
          >
            <span className="sr-only">Variation </span>
            {signed(flows.netCents)}
          </span>
        )}
      </h3>
      {flows.count === 0 ? (
        <p className="text-muted-foreground px-1 text-sm">
          Aucune opération ce mois-ci.
        </p>
      ) : (
        <dl>
          <FlowBar
            inCents={flows.inCents}
            outCents={Math.abs(flows.outCents)}
            inLabel="Entrées"
            outLabel="Sorties"
          />
        </dl>
      )}
    </section>
  )
}

export function signed(cents: number): string {
  return maskAmount(cents > 0 ? `+${formatCents(cents)}` : formatCents(cents))
}
