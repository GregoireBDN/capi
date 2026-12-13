import { maskAmount } from '@capi/ui/lib/discreet'
import {
  AreaChart,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import {
  ArrowLeftRightIcon,
  FileUpIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type {
  AccountDto,
  AccountMonthFlowsDto,
  BalanceHistoryDto,
} from '#/api/types.gen'
import { FigureTile } from '#/components/shared'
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

  return (
    <Card
      role="region"
      className="min-w-0"
      aria-labelledby="account-balance-title"
    >
      <CardHeader>
        <CardTitle id="account-balance-title">Solde</CardTitle>
      </CardHeader>
      <CardContent className="@container space-y-4">
        {empty ? (
          <EmptyState
            variant="inline"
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
            <div className="space-y-1">
              <p className="text-[clamp(1.5rem,12cqi,2.25rem)] leading-tight font-semibold whitespace-nowrap tabular-nums">
                {account.balanceCents === null
                  ? '—'
                  : formatCents(account.balanceCents)}
              </p>
              {loading ? (
                <Skeleton className="h-4 w-48" />
              ) : (
                <Freshness
                  account={account}
                  history={history}
                  today={today}
                  writable={writable}
                  onImport={onImport}
                />
              )}
            </div>
            {flows && flows.period.status !== 'empty' && (
              <MonthFlows flows={flows} year={year} />
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * « À jour au 9 nov. · importé il y a 3 jours », or a warning when the bank
 * data stops before the end of the previous month.
 */
function Freshness({
  account,
  history,
  today,
  writable,
  onImport,
}: {
  account: AccountDto
  history: BalanceHistoryDto | undefined
  today: string
  writable: boolean
  onImport: () => void
}) {
  const year = today.slice(0, 4)
  const dataUntil = history?.dataUntil ?? null
  // The bank data, or the statement period end when later than its last row.
  const upTo =
    [account.balanceDate, dataUntil]
      .filter((day): day is string => day !== null)
      .sort()
      .at(-1) ?? null
  const imported =
    history?.lastImportOn != null
      ? `importé ${formatAge(daysBetween(history.lastImportOn, today))}`
      : null

  if (isOutOfDate(dataUntil, today)) {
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
            Dernier import {imported.replace(/^importé /, '')}.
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

  return (
    <p className="text-muted-foreground text-sm">
      {[upTo && `À jour au ${formatShortDay(upTo, year)}`, imported]
        .filter(Boolean)
        .join(' · ')}
    </p>
  )
}

/** Money in and out of the month, transfers included, then the change. */
function MonthFlows({
  flows,
  year,
}: {
  flows: AccountMonthFlowsDto
  year: string
}) {
  const { period } = flows
  const month = formatMonth(period.month)
  const heading =
    period.status === 'partial' && period.dataUntil
      ? `${month} · jusqu’au ${formatShortDay(period.dataUntil, year)}`
      : month
  return (
    <section aria-label={`Mouvements de ${month.toLowerCase()}`}>
      <h3 className="text-muted-foreground mb-2 text-xs font-medium">
        {heading}
      </h3>
      {flows.count === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucune opération ce mois-ci.
        </p>
      ) : (
        <dl className="grid grid-cols-1 gap-2 @[36rem]:grid-cols-3">
          <FigureTile
            variant="dl"
            label="Entrées"
            value={signed(flows.inCents)}
            notes={[
              flows.transfersInCents !== 0 &&
                `dont ${formatCents(flows.transfersInCents)} de virements`,
            ]}
          />
          <FigureTile
            variant="dl"
            label="Sorties"
            value={formatCents(flows.outCents)}
            notes={[
              flows.transfersOutCents !== 0 &&
                `dont ${formatCents(-flows.transfersOutCents)} de virements`,
            ]}
          />
          <FigureTile
            variant="dl"
            label="Variation"
            value={signed(flows.netCents)}
            tone={
              flows.netCents > 0
                ? 'good'
                : flows.netCents < 0
                  ? 'bad'
                  : undefined
            }
          />
        </dl>
      )}
    </section>
  )
}

export function signed(cents: number): string {
  return maskAmount(cents > 0 ? `+${formatCents(cents)}` : formatCents(cents))
}

/* ------------------------------------------------------------------------ */

const balanceConfig = {
  balance: { label: 'Solde', color: 'var(--chart-1)' },
} satisfies ChartConfig

const balanceWithStatementsConfig = {
  balance: { label: 'Solde', color: 'var(--chart-1)' },
  statement: { label: 'Solde de relevé', color: 'var(--chart-4)' },
} satisfies ChartConfig

/**
 * The end-of-day balance over 12 months (bank values), the statement
 * balances as dots. Hidden until there are two days to draw.
 */
export function BalanceChart({
  history,
  today,
}: {
  history: BalanceHistoryDto
  today: string
}) {
  if (history.points.length < 2 || history.from === null) return null
  const statements = new Map(
    history.statements.map((s) => [s.date, s.valueCents]),
  )
  const withStatements = statements.size > 0
  const data = history.points.map((point) => ({
    date: point.date,
    balance: point.balanceCents,
    ...(withStatements && { statement: statements.get(point.date) ?? null }),
  }))
  const since = formatShortDay(history.from, today.slice(0, 4))
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Évolution du solde</CardTitle>
        <CardDescription>
          Chaque jour depuis le {since}
          {withStatements && ' · points : soldes de relevés'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AreaChart
          data={data}
          index="date"
          config={withStatements ? balanceWithStatementsConfig : balanceConfig}
          dotSeries={['statement']}
          indexScale="time"
          tooltipIndexFormatter={(date) => formatShortDay(date)}
          indexLabel="Date"
          label={`Solde du compte chaque jour depuis le ${since}`}
          dataTable="none"
          height={220}
        />
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------------ */
