import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  EmptyState,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  FileUpIcon,
  HistoryIcon,
  RepeatIcon,
  SettingsIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ForecastDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import {
  belowThresholdWords,
  forecastSpan,
  isProjectedAccount,
  staleWords,
} from '@capi/shared/forecast'
import { accountsQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { LoadError } from '#/components/errors'
import { ForecastCurve } from './ForecastCurve'
import { ForecastItems } from './ForecastItems'
import { ForecastSettings } from './ForecastSettings'
import { forecastQuery } from './queries'
import { useForecastThreshold } from './threshold'

/** Warning shown when the projection goes under the threshold. */
function BelowThresholdAlert({ forecast }: { forecast: ForecastDto }) {
  const words = belowThresholdWords(forecast)
  if (!words) return null
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{words.title}</AlertTitle>
      <AlertDescription>{words.note}</AlertDescription>
    </Alert>
  )
}

/**
 * The data stops more than `staleAfterDays` before today (#215): the forecast
 * is only indicative and raises no low-balance alert. One white line (the
 * owner's « Ligne blanche », 2026-12-30): an amber clock, how far the
 * statements go, and « Importer ». An expense is noted with the « + ».
 */
function StaleForecastNotice({ forecast }: { forecast: ForecastDto }) {
  if (!forecast.stale) return null
  const words = staleWords(forecast)
  return (
    <section
      aria-label={words.note}
      className="card-surface flex items-center gap-1.5 rounded-full py-1 pr-2 pl-3"
    >
      <HistoryIcon aria-hidden className="text-chart-warning size-4 shrink-0" />
      <p className="min-w-0 flex-1 truncate text-[0.82rem] font-semibold">
        {words.title}
      </p>
      <Link
        to={ROUTES.import}
        aria-label="Importer un relevé"
        className="text-primary focus-visible:ring-ring/50 touch-hitbox relative inline-flex shrink-0 items-center gap-1 rounded-full px-1 py-1.5 text-[0.82rem] font-semibold outline-none focus-visible:ring-[3px] [&_svg]:size-4"
      >
        <FileUpIcon aria-hidden />
        {/* The icon alone on the narrowest phones, like « + Ajouter ». */}
        <span className="max-[359px]:sr-only">Importer</span>
      </Link>
    </section>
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
  const choices = (accounts.data ?? []).filter(isProjectedAccount)

  return (
    // One column on every screen (E), sections titled on the page.
    <div className="@container space-y-6 pb-4">
      <PageHeader
        title="Prévision"
        // A page of the Menu, as in the phone app (#1551): its tile goes
        // back there, since no card of the dashboard opens it any more.
        back={{ label: 'Menu', to: ROUTES.menu }}
        leading={<PageTile icon={<TrendingUpIcon />} back />}
        description={data ? forecastSpan(data) : undefined}
      />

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
        <LoadError error={forecast.error} onRetry={() => forecast.refetch()} />
      )}

      {data && data.accounts.length === 0 && <NoAccount />}

      {data && data.accounts.length > 0 && (
        <>
          <StaleForecastNotice forecast={data} />
          <BelowThresholdAlert forecast={data} />
          <ForecastCurve
            forecast={data}
            // The settings behind a round white gear beside the big figure,
            // where they act.
            action={
              <button
                type="button"
                className="card-surface focus-visible:ring-ring/50 touch-hitbox relative grid size-9 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] [&_svg]:size-[1.1rem]"
                aria-label="Réglages"
                onClick={() => setSettingsOpen(true)}
              >
                <SettingsIcon aria-hidden />
              </button>
            }
          />
          {data.recurringItemCount === 0 && <NoRecurringItems />}
          {(data.recurringItemCount > 0 || data.estimate) && (
            <ForecastItems forecast={data} />
          )}
        </>
      )}
    </div>
  )
}
