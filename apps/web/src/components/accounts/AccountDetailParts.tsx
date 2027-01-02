import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  EmptyState,
} from '@capi/ui'
import {
  ClockAlertIcon,
  PencilIcon,
  PlusIcon,
  LineChartIcon,
} from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type {
  AccountDto,
  AccountPerformanceDto,
  AccountType,
} from '#/api/types.gen'
import { AccountLogo, PageBack, PageHeader } from '#/components/app-shell'
import type { PageAction, PageBackLink, PageMain } from '#/components/app-shell'
import { ExchangeImportSheet, useCryptoSourceDetail } from '#/components/crypto'
import { useMovementsDetail, AccountDetails } from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { LoadError } from '#/components/errors'
import { ROUTES } from '#/lib/routes'
import { AccountEditor } from './AccountEditor'
import { valueAgeText } from './labels'
import { useLinkedTransfersDetail } from './LinkedTransfers'
import { useDividendsDetail } from '#/components/positions'

export function AccountHeader({
  account,
  back,
  main,
  actions = [],
}: {
  account: AccountDto
  /** The page it was opened from (#324), « Comptes » by default. */
  back: PageBackLink
  /** What updates its figure, in the header by its icon alone. */
  main?: PageMain
  /** At the page's end, before « Modifier le compte ». */
  actions?: PageAction[]
}) {
  const [editing, setEditing] = useState(false)
  return (
    <>
      <PageHeader
        back={back}
        // Its logo beside its name, the way back too (the owner,
        // 2026-12-18: « intégrer le bouton retour dans le badge »).
        leading={<AccountLogo type={account.type} back />}
        title={account.name}
        compactTitle
        noFigure
        titleAddon={
          account.archivedAt && (
            <Badge variant="secondary" outline>
              Archivé
            </Badge>
          )
        }
        description={account.institution ?? undefined}
        main={main}
        actions={[
          ...actions,
          {
            label: account.archivedAt ? 'Réactiver…' : 'Modifier le compte',
            icon: <PencilIcon />,
            onSelect: () => setEditing(true),
          },
        ]}
      />
      <AccountEditor
        open={editing}
        onOpenChange={setEditing}
        account={account}
      />
    </>
  )
}

const STALE_TITLES =
  'Mettez à jour le prix de vos titres pour garder votre patrimoine à jour.'

/** What brings a value up to date, where it is not typed from a statement. */
const STALE_ADVICE: Partial<Record<AccountType, string>> = {
  crypto:
    'Mettez à jour vos avoirs ou les cours pour garder votre patrimoine à jour.',
  brokerage: STALE_TITLES,
  securities: STALE_TITLES,
}

/** The account could not be read, or is no longer there. */
export function AccountFailed({
  back,
  error,
  onRetry,
}: {
  back: PageBackLink
  error: unknown
  onRetry: () => Promise<unknown>
}) {
  return (
    <div>
      <PageBack back={back} className="mb-3" />
      <LoadError
        error={error}
        onRetry={onRetry}
        goneTitle="Compte introuvable"
        fallback={
          <Button asChild size="lg">
            <Link to={ROUTES.accounts}>Mes comptes</Link>
          </Button>
        }
      />
    </div>
  )
}

/** An investment whose latest value is old: a nudge to update it. */
export function StaleValueAlert({
  performance,
  type,
}: {
  performance: AccountPerformanceDto
  type: AccountType
}) {
  if (!performance.stale || !performance.valueDate) return null
  return (
    <Alert variant="warning">
      <ClockAlertIcon aria-hidden />
      <AlertTitle>
        {valueAgeText(performance.valueDate, performance.daysSinceLatest ?? 0)}
      </AlertTitle>
      <AlertDescription>
        {STALE_ADVICE[type] ??
          'Ajoutez la valeur de votre dernier relevé pour garder votre patrimoine à jour.'}
      </AlertDescription>
    </Alert>
  )
}

/** An investment account without any value yet. */
export function NoValueYet({ onAdd }: { onAdd?: () => void }) {
  return (
    <EmptyState
      icon={<LineChartIcon />}
      title="Pas encore de valeur"
      actions={
        onAdd && (
          <Button size="lg" iconStart={<PlusIcon />} onClick={onAdd}>
            Ajouter une valeur
          </Button>
        )
      }
    />
  )
}

/**
 * « Plus d’informations » of a PEA, a compte-titres, a life insurance or
 * employee savings (#447): the linked transfers, a compte-titres' dividends
 * (#414), the values, where a statement of the lines is its day's row (#1281).
 */
export function InvestmentDetails({
  account,
  performance,
  writable,
  valueHistory,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  writable: boolean
  valueHistory: AccountDetail | null
}) {
  const transfers = useLinkedTransfersDetail({
    accountId: account.id,
    performance,
  })
  const dividends = useDividendsDetail({
    account,
    enabled: account.type === 'securities',
    writable,
  })
  return <AccountDetails items={[transfers, dividends, valueHistory]} />
}

/**
 * « Plus d’informations » of an exchange or a manual crypto account (#447):
 * its movements, then its export to import or its source to change (#1282).
 * An exchange's « Importer un export » panel lives here, opened by its row
 * and by the page's action.
 */
export function CryptoDetails({
  account,
  writable,
  exportOpen,
  onExportOpen,
}: {
  account: AccountDto
  writable: boolean
  exportOpen: boolean
  onExportOpen: (open: boolean) => void
}) {
  const movements = useMovementsDetail(account.id)
  const source = useCryptoSourceDetail({
    account,
    writable,
    onImport: () => onExportOpen(true),
  })
  return (
    <>
      <AccountDetails items={[movements, source.detail]} />
      {source.sheets}
      {writable && account.cryptoSource === 'exchange' && (
        <ExchangeImportSheet
          open={exportOpen}
          onOpenChange={onExportOpen}
          accountId={account.id}
        />
      )}
    </>
  )
}
