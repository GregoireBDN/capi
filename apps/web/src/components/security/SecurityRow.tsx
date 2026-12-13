import { ChevronRightIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { SettingsIcon } from '#/components/settings'
import { StateDisc } from '#/components/shared'
import type { DiscState } from '#/components/shared'

/** One topic: its icon, its name, its state as a disc, a chevron. */
export function Row({
  icon,
  title,
  state,
  onClick,
}: {
  icon: ComponentType
  title: string
  state?: DiscState
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <SettingsIcon icon={icon} tone="primary" />
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        {state && <StateDisc state={state} />}
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}
