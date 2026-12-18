import {
  AnswerFigure,
  cn,
  Legend,
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  EmptyState,
  IconDisc,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  FileUpIcon,
  HistoryIcon,
  PlusIcon,
  RepeatIcon,
  SettingsIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ForecastDto } from '#/api/types.gen'
import { PageHeader, PageTitleEnd } from '#/components/app-shell'
import { ManualTransactionSheet } from '#/components/expenses'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import { formatShortDay } from '#/components/subscriptions'
import {
  formatCents,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '#/lib/money'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { ForecastChart } from './ForecastChart'
import { ForecastItems } from './ForecastItems'
import { ForecastSettings } from './ForecastSettings'
import { forecastQuery } from './queries'
import { useForecastThreshold } from './threshold'

/** Warning shown when the projection goes under the threshold. */
export function BelowThresholdAlert({ forecast }: { forecast: ForecastDto }) {
  const below = forecast.belowThreshold
  if (!below) return null
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>
        Solde sous {formatCents(forecast.thresholdCents)} le{' '}
        {formatShortDay(below.date)}
      </AlertTitle>
      <AlertDescription>
        Point bas prévu : {formatCents(forecast.lowest.balanceCents)} le{' '}
        {formatShortDay(forecast.lowest.date)}
      </AlertDescription>
    </Alert>
  )
}

/**
 * The data stops more than `staleAfterDays` before today (#215): the forecast
 * is only indicative and raises no low-balance alert. Importing a statement
 * or noting the expenses since makes it reliable again.
 */
export function StaleForecastNotice({ forecast }: { forecast: ForecastDto }) {
  const [addOpen, setAddOpen] = useState(false)
  if (!forecast.stale) return null
  // One line and two keys (owner, 2026-12-18: « on a la flemme de lire »):
  // how far the statements go, then import or note an expense.
  return (
    <section
      aria-label="Prévision indicative"
      className="glass-card rounded-card space-y-3 p-3"
    >
      <div className="flex items-center gap-3 px-1">
        <IconDisc color="var(--chart-warning)" tone="tint" size="lg">
          <HistoryIcon />
        </IconDisc>
        <p className="min-w-0 flex-1">
          <span className="block font-semibold">
            {forecast.knownUntil
              ? `Relevés au ${formatShortDay(forecast.knownUntil)}`
              : 'Aucun relevé'}
          </span>
          <span className="text-muted-foreground block text-xs">
            Prévision indicative
          </span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild>
          <Link to={ROUTES.import} aria-label="Importer un relevé">
            <FileUpIcon aria-hidden />
            Importer
          </Link>
        </Button>
        <Button
          variant="secondary"
          aria-label="Ajouter une dépense"
          onClick={() => setAddOpen(true)}
        >
          <PlusIcon aria-hidden />
          Dépense
        </Button>
      </div>
      <ManualTransactionSheet open={addOpen} onOpenChange={setAddOpen} />
    </section>
  )
}

/**
 * The answer (E): the month-end balance as the page's one figure, what it
 * moves from today beside it, then the low point and what is still to pay
 * and to receive, on the page (no tiles).
 */
function ForecastAnswer({ forecast }: { forecast: ForecastDto }) {
  const charges =
    forecast.expectedDebitsCents + (forecast.estimate?.totalCents ?? 0)
  const delta = forecast.endBalanceCents - forecast.startingBalanceCents
  return (
    <AnswerFigure
      aria-label="Chiffres clés"
      label="Solde prévu fin de mois"
      value={formatWholeEuros(forecast.endBalanceCents)}
      tone={forecast.endBalanceCents < 0 ? 'bad' : 'neutral'}
      aside={
        delta !== 0 && (
          <span
            className={cn(
              'text-sm font-semibold whitespace-nowrap tabular-nums',
              delta > 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
            )}
          >
            <span className="sr-only">par rapport au solde actuel : </span>
            {formatSignedWholeEuros(delta)}
          </span>
        )
      }
      className="space-y-3"
    >
      <p className="text-muted-foreground text-sm">
        Aujourd’hui{' '}
        <span className="text-foreground font-semibold tabular-nums">
          {formatWholeEuros(forecast.startingBalanceCents)}
        </span>
        {' · '}Point bas{' '}
        <span className="text-foreground font-semibold tabular-nums">
          {formatWholeEuros(forecast.lowest.balanceCents)}
        </span>{' '}
        le {formatShortDay(forecast.lowest.date)}
      </p>
      <Legend
        className="gap-x-4"
        items={[
          {
            label: 'À payer',
            color: 'var(--chart-expense)',
            marker: 'square',
            amount: formatWholeEuros(-charges),
          },
          {
            label: 'À recevoir',
            color: 'var(--chart-income)',
            marker: 'square',
            amount: formatWholeEuros(forecast.expectedCreditsCents),
          },
        ]}
      />
    </AnswerFigure>
  )
}

function NoRecurringItems() {
  return (
    <EmptyState
      icon={<RepeatIcon />}
      tone="var(--chart-7)"
      title="Aucun abonnement confirmé"
      actions={
        <Button asChild size="lg">
          <Link to={ROUTES.subscriptions}>Confirmer mes abonnements</Link>
        </Button>
      }
    />
  )
}

function NoAccount() {
  return (
    <EmptyState
      icon={<FileUpIcon />}
      title="Aucun compte courant"
      actions={
        <Button asChild size="lg">
          <Link to={ROUTES.import}>Importer un relevé</Link>
        </Button>
      }
    />
  )
}

function ForecastSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}

/**
 * "Prévision fin de mois": the current balance of the selected accounts, the
 * confirmed recurring items still expected this month and, optionally, the
 * usual day-to-day spending, projected day by day until month end.
 */
export function ForecastPage() {
  const [thresholdCents, setThresholdCents] = useForecastThreshold()
  const [accountIds, setAccountIds] = useState<string[] | undefined>()
  const [includeVariable, setIncludeVariable] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const isMobile = useIsMobile()
  const accounts = useQuery(accountsQuery)
  const forecast = useQuery(
    forecastQuery({ accountIds, thresholdCents, includeVariable }),
  )
  const data = forecast.data
  const choices = (accounts.data ?? []).filter(
    (account) => isImportedAccount(account) && account.archivedAt === null,
  )

  return (
    // One column on every screen (E), sections titled on the page.
    <div className="@container mx-auto max-w-2xl space-y-6 pb-4">
      <PageHeader
        title="Prévision fin de mois"
        description={
          data
            ? `Du ${formatShortDay(data.projectedFrom)} au ${formatShortDay(data.monthEnd)}`
            : undefined
        }
      />

      {/* The settings behind a gear, in a sheet (owner, 2026-12-18). */}
      <PageTitleEnd>
        <Button
          variant="secondary"
          iconOnly
          className="size-11 rounded-full"
          aria-label="Réglages"
          onClick={() => setSettingsOpen(true)}
        >
          <SettingsIcon />
        </Button>
      </PageTitleEnd>
      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side={editorSide(isMobile)} className="gap-0">
          <EditorHeader title="Réglages" />
          <SheetScroll className="px-4 pt-2 pb-6">
            <ForecastSettings
              accounts={choices}
              selectedIds={accountIds ?? data?.accounts.map((a) => a.id) ?? []}
              onSelectedIdsChange={setAccountIds}
              thresholdCents={thresholdCents}
              onThresholdChange={setThresholdCents}
              includeVariable={includeVariable}
              onIncludeVariableChange={setIncludeVariable}
            />
          </SheetScroll>
        </SheetContent>
      </Sheet>

      {forecast.isPending && <ForecastSkeleton />}

      {forecast.isError && !data && (
        <Alert variant="destructive">
          <AlertTitle>Impossible de calculer la prévision.</AlertTitle>
          <AlertDescription>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => void forecast.refetch()}
            >
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {data && data.accounts.length === 0 && <NoAccount />}

      {data && data.accounts.length > 0 && (
        <>
          <StaleForecastNotice forecast={data} />
          <BelowThresholdAlert forecast={data} />
          <ForecastAnswer forecast={data} />
          <ForecastChart forecast={data} />
          {data.recurringItemCount === 0 && <NoRecurringItems />}
          {(data.recurringItemCount > 0 || data.estimate) && (
            <ForecastItems forecast={data} />
          )}
        </>
      )}
    </div>
  )
}
