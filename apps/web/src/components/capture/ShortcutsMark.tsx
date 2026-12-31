import { cn } from '@capi/ui/lib/utils'

/**
 * Raccourcis's mark, redrawn: two tilted squares over one another on a dark
 * tile. Apple's own picture is not in the repository.
 */
export function ShortcutsMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 34 34"
      aria-hidden
      className={cn('size-[30px] shrink-0', className)}
    >
      <defs>
        <linearGradient id="capi-sc-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5fa2" />
          <stop offset="1" stopColor="#ff9d4d" />
        </linearGradient>
        <linearGradient id="capi-sc-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31d6f5" />
          <stop offset="1" stopColor="#4b6bff" />
        </linearGradient>
      </defs>
      <rect width="34" height="34" rx="9" fill="#1d1f3a" />
      <rect
        x="10"
        y="6"
        width="14"
        height="14"
        rx="4"
        transform="rotate(45 17 13)"
        fill="url(#capi-sc-a)"
      />
      <rect
        x="10"
        y="14"
        width="14"
        height="14"
        rx="4"
        transform="rotate(45 17 21)"
        fill="url(#capi-sc-b)"
        opacity="0.9"
      />
    </svg>
  )
}
