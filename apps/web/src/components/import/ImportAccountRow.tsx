import {
  formatShortDay,
  missingMonths,
  coverageMonths,
} from '@capi/shared/statements'
import type { AccountImports as Grouped } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { IconDisc, ItemRow } from '@capi/ui'
import {
  CheckIcon,
  HourglassIcon,
  LinkIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ImportSummaryDto } from '#/api'
import { currentDay } from '@capi/shared/calendar'
import { balanceHistoryQuery } from '#/components/account-core'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { plural } from './format'

function lastDay(item: ImportSummaryDto, thisYear: string): string {
  return formatShortDay(
    currentDay(new Date(item.committedAt ?? item.createdAt)),
    thisYear,
  )
}

interface AccountRowProps {
  group: AccountImports
  today: string
  /** A connected bank updates it (#1314). */
  fed?: boolean
}

/** The days where the account's balances do not follow on, counted. */
function useGapCount(group: AccountImports): number {
  const imported = group.imports.some((item) => item.status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  return imported ? (history.data?.gaps.length ?? 0) : 0
}

/**
 * One account of Relevés as a line (the owner's « Une ligne par compte »,
 * 2026-12-26): icon, name, ✓ and the day of its last import or, in amber,
 * what is missing; it opens the account's own page.
 */
export function ImportAccountLine({
  group,
  today,
  fed = false,
}: AccountRowProps) {
  const icon = ACCOUNT_TYPE_ICONS[group.type]
  const missing = missingMonths(coverageMonths(group.imports, today))
  const gaps = useGapCount(group)
  return (
    <ItemRow
      asChild
      leading={
        <IconDisc color={icon.color} tone="tint" size="lg">
          <icon.icon />
        </IconDisc>
      }
      title={group.name}
      subtitle={
        missing.length > 0 ? (
          <Warning>Manque {missing.join(', ')}</Warning>
        ) : gaps > 0 ? (
          <Warning>{plural(gaps, 'écart de solde', 'écarts de solde')}</Warning>
        ) : (
          <ImportStatus group={group} today={today} />
        )
      }
      trailing={
        fed && (
          <LinkIcon
            aria-label="Reliée à la banque"
            className="text-primary size-4 shrink-0"
          />
        )
      }
    >
      <Link to={ROUTES.importAccount} params={{ accountId: group.id }} />
    </ItemRow>
  )
}

/** Something to look at on the account's page, in amber. */
function Warning({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-warning-foreground dark:text-warning flex items-center gap-1 text-xs">
      <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  )
}

/** ✓ and the day of the last import, or an hourglass while one waits. */
function ImportStatus({ group, today }: Omit<AccountRowProps, 'fed'>) {
  const last = group.imports.find((i) => i.status === 'committed')
  const waiting = group.imports.some((i) => i.status === 'pending')
  return (
    <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs whitespace-nowrap">
      {waiting ? (
        <HourglassIcon
          aria-label="Aperçu en attente"
          className="text-warning-foreground dark:text-warning size-3.5"
        />
      ) : (
        last && (
          <CheckIcon
            aria-label="Dernier import"
            className="text-success-foreground dark:text-success size-3.5"
          />
        )
      )}
      <span>
        {last ? lastDay(last, today.slice(0, 4)) : !waiting && 'Aucun'}
      </span>
    </span>
  )
}

export type AccountImports = Grouped<ImportSummaryDto>
