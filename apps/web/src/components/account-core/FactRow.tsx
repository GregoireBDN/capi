import { cn, SettingDisc } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const ROW =
  'flex min-h-[56px] w-full items-center gap-3 px-3 text-left text-[16px]'

/**
 * A fact of an investment account, a row like those of Réglages (#1340, the
 * owner's « Lignes comme Réglages »): an icon, a word, the figure in bold.
 * With `onClick` the row opens its editor and ends with « › ».
 */
export function FactRow({
  icon,
  color,
  label,
  children,
  onClick,
  name,
}: {
  icon: LucideIcon
  color: string
  label: ReactNode
  /** The figure, at the end of the row. */
  children: ReactNode
  onClick?: () => void
  /** Accessible name of the row when it opens an editor. */
  name?: string
}) {
  const body = (
    <>
      <SettingDisc icon={icon} color={color} />
      <span className="shrink-0">{label}</span>
      <span className="ml-auto min-w-0 text-right font-semibold tabular-nums">
        {children}
      </span>
    </>
  )
  if (!onClick) return <div className={ROW}>{body}</div>
  return (
    <button
      type="button"
      aria-label={name}
      onClick={onClick}
      className={cn(
        ROW,
        'hover:bg-muted focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
      )}
    >
      {body}
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[18px] shrink-0"
      />
    </button>
  )
}
