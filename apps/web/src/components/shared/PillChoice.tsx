import { cn } from '@capi/ui'

/**
 * A few choices in a row, the chosen one a blue pill (the owner's
 * « C · Pastille bleue », dashboard 2026-12-14): Patrimoine's periods,
 * Salaire's years (#1095). A radio group.
 */
export function PillChoice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  /** What is chosen, for readers: « Période du graphique ». */
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'flex gap-1.5 text-sm font-semibold max-[360px]:gap-1',
        className,
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'focus-visible:ring-ring relative rounded-full px-3.5 py-1.5 whitespace-nowrap max-[360px]:px-2.5 outline-none focus-visible:ring-2 pointer-coarse:touch-hitbox',
            value === option.value
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
