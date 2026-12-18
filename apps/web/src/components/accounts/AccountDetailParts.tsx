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
import { useState } from 'react'
import type {
  DividendDto,
  AccountDto,
  AccountPerformanceDto,
} from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { AccountLogo } from '#/components/shared'
import type { PageBackLink, PageAction } from '#/components/app-shell'
import { cryptoSourceDetail } from '#/components/crypto'
import { useMovementsDetail, AccountDetails } from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { AccountEditor } from './AccountEditor'
import { valueAgeText } from './labels'
import { useLinkedTransfersDetail } from './LinkedTransfers'
import { useDividendsDetail, useStatementsDetail } from '#/components/positions'

export function AccountHeader({
  account,
  back,
  actions = [],
}: {
  account: AccountDto
  /** The page it was opened from (#324), « Comptes » by default. */
  back: PageBackLink
  /** Page actions before « Modifier » (import, add, update the value…). */
  actions?: PageAction[]
}) {
  const [editing, setEditing] = useState(false)
  return (
    <>
      <PageHeader
        back={back}
        // Its logo beside its name, like the other pages' tile (the owner,
        // 2026-12-18: « le badge du compte est mal positionné »).
        leading={<AccountLogo type={account.type} />}
        title={account.name}
        compactTitle
        titleAddon={
          account.archivedAt && (
            <Badge variant="secondary" outline>
              Archivé
            </Badge>
          )
        }
        description={account.institution ?? undefined}
        actions={[
          ...actions,
          {
            label: account.archivedAt ? 'Réactiver…' : 'Modifier',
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

/** An investment whose latest value is old: a nudge to update it. */
export function StaleValueAlert({
  performance,
  crypto,
}: {
  performance: AccountPerformanceDto
  crypto: boolean
}) {
  if (!performance.stale || !performance.valueDate) return null
  return (
    <Alert variant="warning">
      <ClockAlertIcon aria-hidden />
      <AlertTitle>
        {valueAgeText(performance.valueDate, performance.daysSinceLatest ?? 0)}
      </AlertTitle>
      <AlertDescription>
        {crypto
          ? 'Mettez à jour vos avoirs ou les cours pour garder votre patrimoine à jour.'
          : 'Ajoutez la valeur de votre dernier relevé pour garder votre patrimoine à jour.'}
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
 * employee savings (#447): the linked transfers, the statements of the lines
 * (#413), a compte-titres' dividends (#414), the typed values.
 */
export function InvestmentDetails({
  account,
  performance,
  writable,
  valueHistory,
  onAddDividend,
  onEditDividend,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  writable: boolean
  valueHistory: AccountDetail | null
  onAddDividend: () => void
  onEditDividend: (dividend: DividendDto) => void
}) {
  const transfers = useLinkedTransfersDetail({
    accountId: account.id,
    performance,
  })
  const statements = useStatementsDetail({
    accountId: account.id,
    writable,
    enabled: account.type === 'brokerage' || account.type === 'securities',
  })
  const dividends = useDividendsDetail({
    accountId: account.id,
    enabled: account.type === 'securities',
    onAdd: writable ? onAddDividend : undefined,
    onEdit: writable ? onEditDividend : undefined,
  })
  return (
    <AccountDetails items={[transfers, statements, dividends, valueHistory]} />
  )
}

/**
 * « Plus d’informations » of an exchange or a manual crypto account (#447):
 * its movements, then where its holdings come from.
 */
export function CryptoDetails({
  account,
  writable,
}: {
  account: AccountDto
  writable: boolean
}) {
  const movements = useMovementsDetail(account.id)
  return (
    <AccountDetails
      items={[movements, cryptoSourceDetail(account, writable)]}
    />
  )
}
