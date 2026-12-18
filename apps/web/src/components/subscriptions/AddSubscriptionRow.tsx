import { IconDisc } from '@capi/ui'
import type { ReactNode } from 'react'

/**
 * One setting: a tinted disc, then its few words above its control (on the
 * phone a label sits above its value, the controls get the row's width).
 */
export function FieldRow({
  icon,
  label,
  htmlFor,
  color,
  children,
}: {
  icon: ReactNode
  label: string
  htmlFor: string
  /** The disc's colour (`var(--chart-1)`). */
  color: string
  children: ReactNode
}) {
  return (
    <div className="card-surface flex items-center gap-3 rounded-xl px-3 py-2">
      <IconDisc color={color} size="lg">
        {icon}
      </IconDisc>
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
