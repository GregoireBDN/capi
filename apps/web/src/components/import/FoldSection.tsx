import { IconDisc, ItemRow } from '@capi/ui'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * A kind of lines of a statement, folded into one row (the page that
 * confirms a statement): its disc, a few words, how many, and its lines
 * under it once opened.
 */
export function FoldSection({
  icon,
  color,
  title,
  count,
  defaultOpen = false,
  children,
}: {
  icon: ReactNode
  /** The disc's colour (a chart token). */
  color: string
  title: string
  /** How many, or a word that says it (« 2 écarts »). */
  count: number | string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section aria-label={title} className="space-y-2">
      <ItemRow
        variant="card"
        leading={
          <IconDisc color={color} tone="tint" size="lg">
            {icon}
          </IconDisc>
        }
        title={title}
        amount={
          <span className="text-muted-foreground font-semibold tabular-nums">
            {count}
          </span>
        }
        open={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div id={id} className="space-y-2">
          {children}
        </div>
      )}
    </section>
  )
}
