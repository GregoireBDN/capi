import { cn } from '@capi/ui'
import { Link2Icon } from 'lucide-react'

/** Discs for contacts: one per name, never a meaning (#359). */
const COLORS = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
  'bg-chart-7',
  'bg-chart-8',
]

/** A contact's disc colour (a `bg-chart-*` class), the same everywhere. */
export function colorOfContact(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

/** A contact's colour as a CSS value (`var(--chart-3)`), for a tile. */
export function contactColor(name: string): string {
  return `var(--${colorOfContact(name).slice('bg-'.length)})`
}

/** Up to two initials. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? `${words[0][0]}${words[1][0]}`
      : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

/**
 * A contact's initials on a disc of their own colour; `linked`: a small link
 * badge, the contact is linked to a Capi user (#561).
 */
export function ContactAvatar({
  name,
  size = 'md',
  linked = false,
  className,
}: {
  name: string
  size?: 'sm' | 'md'
  linked?: boolean
  className?: string
}) {
  if (linked) {
    return (
      <span className="relative inline-flex shrink-0">
        <ContactAvatar name={name} size={size} className={className} />
        <span
          aria-hidden
          className="bg-primary text-primary-foreground ring-background absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full ring-2"
        >
          <Link2Icon className="size-2.5" />
        </span>
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        size === 'sm' ? 'size-7 text-[0.6rem]' : 'size-8 text-xs',
        colorOfContact(name),
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}
