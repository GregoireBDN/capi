import { cn } from '@capi/ui'
import type { ReactNode } from 'react'

/**
 * One setting: a tinted disc, then its few words above its control (on the
 * phone a label sits above its value, the controls get the row's width).
 */
export function Row({
  icon,
  label,
  htmlFor,
  tint,
  children,
}: {
  icon: ReactNode
  label: string
  htmlFor: string
  tint: string
  children: ReactNode
}) {
  return (
    <div className="glass-card flex items-center gap-3 rounded-xl px-3 py-2">
      <span
        aria-hidden
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-white [&_svg]:size-4',
          tint,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <label
          htmlFor={htmlFor}
          className="text-muted-foreground block truncate text-sm"
        >
          {label}
        </label>
        <div className="min-w-0 [&>*]:w-full">{children}</div>
      </div>
    </div>
  )
}
