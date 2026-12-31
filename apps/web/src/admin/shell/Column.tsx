import { COUNT_PILL, cn } from '@capi/ui'
import { needOf } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SIDEBAR_ROW } from '#/components/app-shell'
import { Avatar } from '../charts/bead'
import { STUCK_INK } from '../charts/paint'
import { useNewFeedbackCount } from '../feedback/queries'
import { useFigures } from '../figures'
import { wordOf } from '../pages/tester-line'
import { ADMIN_COLUMN, ADMIN_PAGES, ADMIN_PATHS } from '../paths'
import type { AdminPage } from '../paths'
import { AdminBrand } from './AdminMark'
import { AdminLink } from './AdminLink'
import { useIsOn } from './use-path'

/** Past this many, the rest is one tap away. */
const SHOWN = 5

/** A page, exactly as a row of Capi's own column. */
function PageRow({ page, end }: { page: AdminPage; end?: ReactNode }) {
  const here = useIsOn()(page.to)
  return (
    <AdminLink
      to={page.to}
      aria-current={here ? 'page' : undefined}
      data-active={here || undefined}
      className={SIDEBAR_ROW}
    >
      <page.icon aria-hidden />
      <span>{page.label}</span> {end}
    </AdminLink>
  )
}

/**
 * A computer's column (the owner, 2026-12-29: « Colonne utile », the first
 * one was « un peu vide »), with the rows of Capi's: the mark, the pages,
 * who to help, the settings. Its middle scrolls on a low window.
 */
export function Column() {
  const figures = useFigures().data
  const fresh = useNewFeedbackCount()
  const stuck =
    figures?.testers.filter((t) => needOf(t, figures.today) === 'help') ?? []
  const ends: Partial<Record<string, ReactNode>> = {
    [ADMIN_PATHS.feedback]: fresh > 0 && (
      <span className={cn(COUNT_PILL, 'ml-auto')}>{fresh}</span>
    ),
    ...(figures && {
      [ADMIN_PATHS.testers]: (
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">
          {figures.testers.length}
        </span>
      ),
      [ADMIN_PATHS.blocks]: figures.blocks.length > 0 && (
        <span className={cn(COUNT_PILL, 'ml-auto')}>
          {figures.blocks.length}
        </span>
      ),
    }),
  }
  return (
    <aside className="flex w-[min(16rem,34vw)] shrink-0 flex-col p-2 pt-0 max-md:hidden">
      <AdminLink
        to={ADMIN_PATHS.home}
        className="focus-visible:ring-ring/50 mt-1.5 mb-1.5 flex h-12 shrink-0 items-center self-start rounded-lg px-2 outline-none focus-visible:ring-[3px]"
      >
        <AdminBrand size="column" />
      </AdminLink>
      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <nav aria-label="Navigation" className="flex flex-col gap-0.5">
          {ADMIN_COLUMN.map((page) => (
            <PageRow key={page.to} page={page} end={ends[page.to]} />
          ))}
        </nav>
        {figures && stuck.length > 0 && (
          <ToHelp people={stuck} today={figures.today} />
        )}
      </div>
      <PageRow page={ADMIN_PAGES.settings} />
    </aside>
  )
}

const TO_HELP_ID = 'admin-to-help'
const PERSON =
  'focus-visible:ring-ring/50 rounded-control hover:bg-muted/60 flex w-full items-center gap-2.5 px-2 py-2 outline-none focus-visible:ring-[3px]'

/** Who is stopped now and by what, from any page: a tap opens their panel. */
function ToHelp({
  people,
  today,
}: {
  people: readonly Tester[]
  today: string
}) {
  const rest = people.length - SHOWN
  return (
    <section aria-labelledby={TO_HELP_ID} className="mt-6">
      <h2 id={TO_HELP_ID} className="mb-2 px-2 text-sm font-semibold">
        À aider
      </h2>
      <ul className="card-surface rounded-card p-1">
        {people.slice(0, SHOWN).map((t) => (
          <li key={t.id}>
            <AdminLink
              to={ADMIN_PATHS.testers}
              search={{ tester: t.id }}
              className={PERSON}
            >
              <Avatar tester={t} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm leading-tight font-medium">
                  {t.name}
                </span>{' '}
                <span
                  className={cn(
                    'block truncate text-xs leading-snug',
                    t.stop ? STUCK_INK : 'text-muted-foreground',
                  )}
                >
                  {wordOf(t, 'help', today)}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
            </AdminLink>
          </li>
        ))}
        {rest > 0 && (
          <li>
            <AdminLink
              to={ADMIN_PATHS.testers}
              className={cn(PERSON, 'text-muted-foreground text-xs')}
            >
              et {rest} autre{rest > 1 ? 's' : ''}
            </AdminLink>
          </li>
        )}
      </ul>
    </section>
  )
}
