import { ChevronDownIcon } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { FieldError } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'

/**
 * What can be chosen in a money panel (#1631, the owner: « mettre le label et
 * un vrai champ »), under its card: a label, then a field one sees one can
 * tap, with its icon, its value and a ⌄. It opens its page of the same panel
 * (`HalfFormSheet` `page`): a calendar, a list.
 */
export function ChoiceField({
  label,
  icon,
  value,
  note,
  hint,
  error,
  onOpen,
}: {
  label: string
  /** On a round disc, 40px. */
  icon: ReactNode
  value: string
  /** Under it, what there is: « 6 913,63 € disponibles ». */
  note?: string
  /** Nothing is chosen yet: `value` says what to choose, muted. */
  hint?: boolean
  error?: string
  onOpen: () => void
}) {
  const id = useId()
  return (
    <div>
      <p
        id={`${id}-label`}
        className="px-1.5 pb-[7px] text-[16px] leading-tight font-semibold"
      >
        {label}
      </p>
      <button
        type="button"
        id={id}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={error ? true : undefined}
        onClick={onOpen}
        className="card-surface rounded-control focus-visible:ring-ring/50 flex min-h-[58px] w-full items-center gap-3 py-2 pr-4 pl-2.5 text-left text-[18px] font-semibold outline-none inset-ring-[1.5px] inset-ring-[color-mix(in_srgb,var(--primary)_32%,var(--card))] focus-visible:ring-[3px] active:translate-y-px aria-invalid:inset-ring-destructive"
      >
        {icon}
        <span id={`${id}-value`} className="min-w-0 flex-1 leading-tight">
          <span
            className={cn(
              note ? 'line-clamp-1' : 'line-clamp-2',
              hint && 'text-muted-foreground font-medium',
            )}
          >
            {value}
          </span>
          {note && (
            <span className="text-muted-foreground block truncate pt-0.5 text-[15px] font-medium tabular-nums">
              {note}
            </span>
          )}
        </span>
        <ChevronDownIcon
          aria-hidden
          strokeWidth={2.2}
          className="text-primary size-[21px] shrink-0"
        />
      </button>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  )
}
