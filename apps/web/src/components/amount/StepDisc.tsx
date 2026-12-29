import { cn } from '@capi/ui/lib/utils'

/**
 * A big round key on each side of a figure (#1691, the owner's « De chaque
 * côté »): it says what it does, « −10 € », « +5 % ». Pale blue on a white
 * card, white on the page. The app's `StepDisc`.
 */
export function StepDisc({
  text,
  label,
  disabled,
  onPage = false,
  onClick,
}: {
  /** What a tap does, on the key: « −10 € ». */
  text: string
  /** The same for readers: « Moins 10 € ». */
  label: string
  disabled?: boolean
  onPage?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'text-primary focus-visible:ring-ring/50 grid size-[62px] shrink-0 touch-manipulation place-items-center rounded-full font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums outline-none select-none',
        'transition-[scale,opacity] duration-150 ease-out focus-visible:ring-[3px] active:scale-94 disabled:opacity-40 motion-reduce:transition-none max-[359px]:size-[54px]',
        // « +7,35 € », the last step of what is left.
        text.length > 6
          ? 'text-[14px] max-[359px]:text-[12.5px]'
          : 'text-[17px] max-[359px]:text-[15px]',
        onPage
          ? 'card-surface'
          : 'bg-[color-mix(in_srgb,var(--primary)_12%,var(--card))]',
      )}
    >
      {text}
    </button>
  )
}
