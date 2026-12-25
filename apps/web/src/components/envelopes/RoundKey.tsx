import { cn } from '@capi/ui/lib/utils'

/** A round 44px key: filled (+), light (−) or plain (pencil). */
export function RoundKey({
  label,
  tone,
  color,
  disabled,
  className,
  onClick,
  children,
}: {
  label: string
  tone: 'filled' | 'light' | 'plain'
  color: string
  disabled?: boolean
  className?: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40 [&_svg]:size-5',
        tone === 'plain' && 'text-muted-foreground [&_svg]:size-4',
        className,
      )}
      style={
        tone === 'plain'
          ? undefined
          : {
              background:
                tone === 'filled'
                  ? color
                  : `color-mix(in srgb, ${color} 14%, transparent)`,
              color: tone === 'filled' ? 'white' : color,
            }
      }
    >
      {children}
    </button>
  )
}
