import { cn, SETTING_GROUP_CLASS, SETTING_ROW_CLASS } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ValueRow {
  id: string
  icon: ReactNode
  /** Whole, on two lines when it is long (#1275). */
  name: string
  /** On the right: a share, an amount. */
  value: string
  /** What a tap opens; without it the row only says its value. */
  onOpen?: () => void
}

/** No disc on the narrowest phones: the name keeps its room. */
export const NARROW_HIDDEN = 'max-[360px]:hidden'

const ROW =
  'rounded-control mx-1.5 min-h-[56px] w-[calc(100%-0.75rem)] gap-2.5 px-1.5 text-[16px]'

/**
 * A name and its value, one row each (#1275, the owner's « des lignes
 * simples »): nothing is set on the row, a tap opens what sets it.
 */
export function ValueRows({
  label,
  rows,
}: {
  label: string
  rows: readonly ValueRow[]
}) {
  return (
    <ul aria-label={label} className={SETTING_GROUP_CLASS}>
      {rows.map((row) => {
        const inside = (
          <>
            {row.icon}
            <span className="min-w-0 flex-1 py-1.5 text-left leading-tight break-words">
              {row.name}
            </span>
            <span className="text-muted-foreground shrink-0 whitespace-nowrap tabular-nums">
              {row.value}
            </span>
            <ChevronRightIcon
              aria-hidden="true"
              className={cn(
                'text-muted-foreground size-[18px] shrink-0',
                !row.onOpen && 'invisible',
              )}
            />
          </>
        )
        return (
          <li key={row.id}>
            {row.onOpen ? (
              <button
                type="button"
                onClick={row.onOpen}
                className={cn(SETTING_ROW_CLASS, ROW)}
              >
                {inside}
              </button>
            ) : (
              <div className={cn(SETTING_ROW_CLASS, ROW)}>{inside}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
