import { cn } from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { walletFill } from './wallet'

/** Where an item goes on the page, and how its section is drawn. */
export interface BandSection {
  title: string
  /** The section's colour: its band, its monograms, its bars. */
  color: string
  icon: ReactNode
}

/**
 * One section of Abonnements (« A · Une carte par section », 2026-12-19):
 * a white card whose head is a band of the section's colour, its icon,
 * its title and, at its end, what it costs a month or how many items wait.
 * Every section of the page is one of these, so the page has one shape and
 * the colour and icon say which section it is.
 *
 * `folded`: an archive section (« Résiliés », « Ignorés »), its band grey
 * and its rows behind a tap; `open` unfolds it at first.
 */
export function BandCard({
  id,
  section,
  hint,
  end,
  action,
  folded = false,
  open = false,
  children,
}: {
  id: string
  section: BandSection
  /** What the section is, in a few words, under its title. */
  hint?: string
  end?: ReactNode
  /** The whole card's action, on its own line in the band. */
  action?: ReactNode
  folded?: boolean
  open?: boolean
  children: ReactNode
}) {
  const head = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-[0.625rem] max-[359px]:size-7 [&_svg]:size-[1.125rem]',
          folded ? 'bg-card text-muted-foreground' : 'bg-white/20',
        )}
      >
        {section.icon}
      </span>
      <span className="min-w-0 flex-1">
        <h3
          id={id}
          className="scroll-mt-28 truncate text-[0.875rem] leading-tight font-bold tracking-tight max-[359px]:text-[0.75rem]"
        >
          {section.title}
        </h3>
        {hint && (
          <p
            className={cn(
              'truncate text-[0.625rem] leading-snug',
              folded ? 'text-muted-foreground' : 'text-white/85',
            )}
          >
            {hint}
          </p>
        )}
      </span>
      {end}
    </>
  )
  const band =
    'flex min-h-12 items-center gap-2.5 px-3 py-2 max-[359px]:gap-2 max-[359px]:px-2.5 [&_[data-slot=count]]:min-w-6'
  if (folded) {
    return (
      <details
        aria-labelledby={id}
        className="group card-surface rounded-card overflow-hidden"
        open={open}
      >
        <summary
          className={cn(
            band,
            'bg-muted/60 focus-visible:ring-ring/50 cursor-pointer list-none outline-none focus-visible:ring-[3px] focus-visible:ring-inset [&::-webkit-details-marker]:hidden',
          )}
        >
          {head}
          <ChevronDownIcon
            aria-hidden="true"
            className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="p-1">{children}</div>
      </details>
    )
  }
  return (
    <section
      aria-labelledby={id}
      data-band={section.title}
      className="card-surface rounded-card overflow-hidden"
    >
      <div
        className="text-white"
        style={{ background: walletFill(section.color) }}
      >
        <div className={band}>{head}</div>
        {action && (
          <div className="flex px-3 pb-2.5 max-[359px]:px-2.5">{action}</div>
        )}
      </div>
      <div className="p-1">{children}</div>
    </section>
  )
}

/** A count at a band's end: a frosted pill (grey on a folded band). */
export function BandCount({
  value,
  label,
  folded = false,
}: {
  value: number
  label: string
  folded?: boolean
}) {
  return (
    <span
      data-slot="count"
      className={cn(
        'grid h-6 shrink-0 place-items-center rounded-full px-2 text-[0.625rem] font-bold tabular-nums',
        folded ? 'bg-muted-foreground/70 text-white' : 'bg-white/25',
      )}
    >
      <span aria-hidden="true">{value}</span>
      <span className="sr-only">{`${value} ${label}`}</span>
    </span>
  )
}

/** A money section's monthly total at its band's end. */
export function BandTotal({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 text-[0.8125rem] font-bold whitespace-nowrap tabular-nums max-[359px]:text-[0.6875rem]">
      {children}
    </span>
  )
}

/**
 * A group of sections under one small capitalised line: « À traiter »,
 * « Ce qui part », « Ce qui rentre », « Rangés ».
 */
export function Zone({
  id,
  title,
  children,
}: {
  id: string
  title: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2
        id={id}
        className="text-muted-foreground px-1 text-[0.5625rem] font-bold tracking-[0.06em] uppercase"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
