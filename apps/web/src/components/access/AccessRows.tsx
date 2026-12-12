import { cn } from '@capi/ui/lib/utils'
import { ChevronRightIcon, KeyRoundIcon, SmartphoneIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SETTINGS_TONES } from '#/components/settings'
import type { SettingsTone } from '#/components/settings'
import { endLabel, lastUseLabel, SCOPE_LABELS } from './access-labels'
import type { AccessItem } from './accesses'

const ROW =
  'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset transition-colors'

/** A settings-style row that opens a sheet. */
export function RowButton({
  icon: Icon,
  tone,
  title,
  state,
  onClick,
}: {
  icon: LucideIcon
  tone: SettingsTone
  title: string
  state: ReactNode
  onClick: () => void
}) {
  return (
    <li>
      <button type="button" className={ROW} onClick={onClick}>
        <span
          aria-hidden
          className={cn(
            'flex size-[32px] shrink-0 items-center justify-center rounded-[8px] [&_svg]:size-[18px]',
            SETTINGS_TONES[tone],
          )}
        >
          <Icon />
        </span>
        <span className="block min-w-0 flex-1">
          <span className="block font-medium break-words">{title}</span>
          <span className="text-muted-foreground block text-xs text-pretty">
            {state}
          </span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}

/** One access: its name, what it may do, its last use and its end. */
export function AccessRow({
  access,
  onOpen,
}: {
  access: AccessItem
  onOpen: () => void
}) {
  const now = new Date()
  const parts = [
    SCOPE_LABELS[access.scope],
    lastUseLabel(access.lastUsedAt, now),
    endLabel(access.expiresAt, access.expired),
  ]
  return (
    <RowButton
      icon={access.kind === 'app' ? SmartphoneIcon : KeyRoundIcon}
      tone={
        access.expired ? 'muted' : access.kind === 'app' ? 'info' : 'primary'
      }
      title={access.name}
      state={<StateParts parts={parts} danger={access.expired ? 2 : null} />}
      onClick={onOpen}
    />
  )
}

/** « Lire seulement · utilisé il y a 2 h · jusqu’au … », each part kept whole. */
function StateParts({
  parts,
  danger,
}: {
  parts: string[]
  /** Index of the part to show in red (an expired end). */
  danger: number | null
}) {
  return (
    <>
      {parts.map((part, index) => (
        <span key={part}>
          <span
            className={cn(
              'whitespace-nowrap',
              index === danger && 'text-destructive',
            )}
          >
            {part}
            {index < parts.length - 1 && '\u00a0·'}
          </span>
          {index < parts.length - 1 && ' '}
        </span>
      ))}
    </>
  )
}
