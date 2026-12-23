import { Card, cn, IconDisc, ItemRow, SheetDescription } from '@capi/ui'
import { CheckIcon, HourglassIcon, LinkIcon } from 'lucide-react'
import type { AccountType, ImportSummaryDto } from '#/api'
import { currentDay } from '@capi/shared/calendar'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { BalanceGaps } from './BalanceGaps'
import { formatShortDay } from './format'
import { coverageMonths } from './import-coverage'
import { ImportedMonths, missingMonths } from './ImportedMonths'

function lastDay(item: ImportSummaryDto, thisYear: string): string {
  return formatShortDay(
    currentDay(new Date(item.committedAt ?? item.createdAt)),
    thisYear,
  )
}

interface AccountCardProps {
  group: AccountImports
  today: string
  activeId?: string
  /** A connected bank updates it (#1314). */
  fed?: boolean
  onOpen: () => void
}

/**
 * One account of the list (#540, #1272):
 * icon, name, the months missing or ✓ and the day of the last
 * import (an hourglass while one waits), its 12 months as a calendar; the
 * row opens its imports.
 */
export function ImportAccountCard({
  group,
  today,
  activeId,
  fed = false,
  onOpen,
}: AccountCardProps) {
  const icon = ACCOUNT_TYPE_ICONS[group.type]
  const months = coverageMonths(group.imports, today)
  const missing = missingMonths(months)
  return (
    <Card className="gap-3 px-3 py-3">
      <ItemRow
        className="px-0"
        aria-label={group.name}
        leading={
          <IconDisc color={icon.color} tone="tint" size="lg">
            <icon.icon />
          </IconDisc>
        }
        title={group.name}
        subtitle={
          missing.length > 0 ? (
            `Manque ${missing.join(', ')}`
          ) : (
            <ImportStatus group={group} today={today} activeId={activeId} />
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
        onClick={onOpen}
      />
      <ImportedMonths months={months} />
      <BalanceGaps group={group} today={today} />
    </Card>
  )
}

interface StatusProps {
  group: AccountImports
  today: string
  activeId?: string
}

/** ✓ and the day of the last import, or an hourglass while one waits. */
function ImportStatus({ group, today, activeId }: StatusProps) {
  const last = group.imports.find((i) => i.status === 'committed')
  const waiting = group.imports.some(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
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

/** The sheet's description: the day of the last import. */
export function LastImport({ group, today }: Omit<StatusProps, 'activeId'>) {
  const last = group.imports.find((i) => i.status === 'committed')
  return (
    <SheetDescription className={last ? undefined : 'sr-only'}>
      {last
        ? `Dernier import le ${lastDay(last, today.slice(0, 4))}`
        : 'Les imports de ce compte'}
    </SheetDescription>
  )
}

/** The account type's icon in its coloured circle. */
export function AccountIcon({ type }: { type: AccountType }) {
  const icon = ACCOUNT_TYPE_ICONS[type]
  return (
    <IconDisc size="xl" className={cn('[&_svg]:size-4', icon.className)}>
      <icon.icon />
    </IconDisc>
  )
}

/** An open account's head on a computer: icon, name, bank, last import. */
export function AccountHeader({ group, today, activeId }: StatusProps) {
  return (
    <div className="flex items-center gap-3">
      <AccountIcon type={group.type} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate leading-tight font-medium">{group.name}</h3>
        {group.institution && (
          <p className="text-muted-foreground text-xs">{group.institution}</p>
        )}
      </div>
      <ImportStatus group={group} today={today} activeId={activeId} />
    </div>
  )
}

export interface AccountImports {
  id: string
  name: string
  type: AccountType
  institution: string | null
  imports: ImportSummaryDto[]
}
