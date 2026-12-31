import { cn } from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SectionTitle } from '#/components/shared'

/** Where an item goes on the page, and how its section is drawn. */
export interface PageSection {
  title: string
  /** The colour of its marks. */
  color: string
  icon: ReactNode
}

/**
 * A money section of Abonnements (#1878): its title and what it costs a
 * month on the page, its rows in one white card under them.
 */
export function ListCard({
  id,
  title,
  total,
  children,
}: {
  id: string
  title: string
  total: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="[&_h2]:scroll-mt-28">
      <SectionTitle
        id={id}
        title={title}
        end={
          <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
            {total}
          </span>
        }
      />
      <div className="card-surface rounded-card p-1">{children}</div>
    </section>
  )
}

/**
 * What waits behind one white row (#1878): « À vérifier » above the lists,
 * « Résiliés » and « Ignorés » under them. `open` unfolds it at first.
 */
export function FoldCard({
  id,
  section,
  count,
  label,
  waiting = false,
  open = false,
  children,
}: {
  id: string
  section: Pick<PageSection, 'title' | 'icon'>
  count: number
  /** The count in words, for screen readers: « résiliés ». */
  label: string
  /** The count asks for something: a full blue badge. */
  waiting?: boolean
  open?: boolean
  children: ReactNode
}) {
  return (
    <details
      aria-labelledby={id}
      className="group card-surface rounded-card overflow-hidden"
      open={open}
    >
      <summary className="focus-visible:ring-ring/50 flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2.5 outline-none max-[360px]:gap-2 focus-visible:ring-[3px] focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        >
          {section.icon}
        </span>
        <h2 id={id} className="min-w-0 flex-1 leading-tight font-medium">
          {section.title}
        </h2>
        <span
          data-slot="count"
          className={cn(
            'grid h-6 min-w-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums',
            waiting
              ? 'bg-primary text-primary-foreground px-2'
              : 'text-muted-foreground',
          )}
        >
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{`${count} ${label}`}</span>
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="p-1 pt-0">{children}</div>
    </details>
  )
}

/** A kind of thing to check inside « À vérifier »: its name, its rows. */
export function FoldGroup({
  id,
  title,
  action,
  children,
}: {
  id: string
  title: string
  /** The whole group's action, level with its name. */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="pt-1 pb-2">
      <div className="flex min-h-9 items-center justify-between gap-3 px-2.5">
        <h3
          id={id}
          className="text-muted-foreground min-w-0 truncate text-xs font-semibold"
        >
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}
