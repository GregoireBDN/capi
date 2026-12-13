import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

export interface PageTab<TKey extends string> {
  key: TKey
  to: string
  label: string
  /** A count beside the label (Opérations' « À revoir », #498). */
  badge?: ReactNode
}

/**
 * A page's two tabs on the month's toolbar (#498, then #505: pills on the
 * month's toolbar, before the month on a computer, a track of their own
 * above it on a phone, the current one a white thumb since E, #1088): Mouvements
 * « Résumé · Opérations », Bilans « Mois · Année » (#712). Each tab
 * is its own URL, one tap between them both ways. Rendered by
 * `MonthBarSlot` on the routes that declare `staticData.pageTabs`.
 */
export function PageTabs<TKey extends string>({
  label,
  tabs,
  current,
  search,
}: {
  /** The page's name, the navigation's accessible name. */
  label: string
  tabs: readonly PageTab<TKey>[]
  current: TKey
  /** The search each tab carries (the month shown, when both are month pages). */
  search?: (tab: PageTab<TKey>) => Record<string, string | number>
}) {
  return (
    <nav
      aria-label={label}
      data-slot="page-tabs"
      // On their track (#505; E, #1088: a segmented control), two equal
      // halves, the wider label's half widening on the narrowest phones
      // rather than letting it out (#711): the current page a raised white
      // thumb (`glass-well`), the other flat in the text's colour, tinted on
      // hover.
      className="grid grid-cols-[repeat(2,minmax(min-content,1fr))] gap-1"
    >
      {/* A smaller label on the narrowest phones (320px): a long label
          keeps room around it in its half (#711). */}
      {tabs.map((tab) => {
        const active = tab.key === current
        return (
          <Link
            key={tab.key}
            to={tab.to}
            search={search?.(tab) ?? {}}
            aria-current={active ? 'page' : undefined}
            data-active={active || undefined}
            className={cn(
              'relative flex h-[calc(2rem-6px)] md:h-[calc(2rem-14px)] min-w-0 items-center justify-center gap-2 rounded-full text-sm max-[359px]:text-[0.8rem] leading-none font-medium whitespace-nowrap no-underline transition-[color,background-color] outline-none pointer-coarse:touch-hitbox',
              'focus-visible:ring-ring/85 focus-visible:ring-[3px]',
              active
                ? 'glass-well text-foreground font-semibold'
                : 'text-foreground/80 hover:bg-foreground/[0.05] hover:text-foreground',
            )}
          >
            {/* The label alone is centred in its half; a count is a small
                badge on its top right corner on a phone, beside it on a
                computer (the owner, #505). */}
            <span className="relative">
              {tab.label}
              {tab.badge}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
