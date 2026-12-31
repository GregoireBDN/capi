import { ClockIcon } from 'lucide-react'

/**
 * Under an account's name when its figure is old: a small clock and « À
 * mettre à jour » (the owner, 2026-12-30, on every list of accounts).
 */
export function StaleNote() {
  return (
    <span className="text-warning-foreground dark:text-warning flex items-center gap-1 text-xs font-medium">
      <ClockIcon aria-hidden className="size-3 shrink-0" />À mettre à jour
    </span>
  )
}
