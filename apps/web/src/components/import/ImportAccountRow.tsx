import { cn, SheetDescription } from '@capi/ui'
import { CheckIcon, HourglassIcon } from 'lucide-react'
import type { AccountType, ImportSummaryDto } from '#/api'
import { currentDay } from '#/lib/calendar'
import { ROW_BUTTON } from '#/lib/row-list'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { formatShortDay } from './format'
import { coverageMonths } from './import-coverage'
import { MonthStrip } from './MonthStrip'

function lastDay(item: ImportSummaryDto, thisYear: string): string {
  return formatShortDay(
    currentDay(new Date(item.committedAt ?? item.createdAt)),
    thisYear,
  )
}

interface AccountRowProps {
  group: AccountImports
  today: string
  activeId?: string
  onOpen: () => void
}

/**
 * One account of the list (#540, the owner's « Une ligne par compte »):
 * icon, name, ✓ and the day of the last import (an hourglass while one
 * waits), its 12 months; the row opens its imports.
 */
export function AccountRow({
  group,
  today,
  activeId,
  onOpen,
}: AccountRowProps) {
  const icon = ACCOUNT_TYPE_ICONS[group.type]
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={group.name}
      className={cn(
        ROW_BUTTON,
        'glass-card rounded-card block space-y-3 px-4 py-3',
      )}
    >
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full',
            icon.className,
          )}
        >
          <icon.icon className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm leading-tight font-medium">
          {group.name}
        </span>
        <ImportStatus group={group} today={today} activeId={activeId} />
      </span>
      <MonthStrip months={coverageMonths(group.imports, today)} />
    </button>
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
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full',
        icon.className,
      )}
    >
      <icon.icon className="size-4" />
    </span>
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
