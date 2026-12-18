import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { useId, useState } from 'react'

/** A delay in words: « 1 semaine », « 2 mois », « 10 jours ». */
export function delayLabel(days: number): string {
  if (days === 1) return '1 jour'
  if (days === 30) return '1 mois'
  if (days % 30 === 0) return `${days / 30} mois`
  if (days % 7 === 0) return days === 7 ? '1 semaine' : `${days / 7} semaines`
  return `${days} jours`
}

/**
 * A delay in days (#909, « C · Comme le Réveil »): one row « Relevé plus
 * vieux que · 2 semaines › » that opens, under it, one row per delay with a
 * check on the chosen one, like the reminder's « Répéter » (#908).
 */
export function DelayChoice({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: readonly number[]
  value: number
  onChange: (days: number) => void
}) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const row =
    'focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 pr-3 pl-4 text-left text-sm outline-none focus-visible:ring-[3px]'
  return (
    <div className="card-surface rounded-card py-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={cn(row, 'rounded-[inherit]')}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-muted-foreground shrink-0">
          {delayLabel(value)}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-5 shrink-0 transition-transform duration-200',
            open && 'rotate-90',
          )}
        />
      </button>
      {open && (
        <div id={listId} role="radiogroup" aria-label={label}>
          {choices.map((days) => {
            const on = days === value
            return (
              <button
                key={days}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  if (!on) onChange(days)
                }}
                className={row}
              >
                <span className="flex-1">{delayLabel(days)}</span>
                {on && (
                  <CheckIcon aria-hidden className="text-primary size-5" />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
