import { cn } from '@capi/ui'
import { needOf } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import type { ComponentProps, ReactNode } from 'react'
import { Avatar } from '../charts/bead'
import { useFigures } from '../figures'
import { ADMIN_PAGES, ADMIN_PATHS, ADMIN_TABS } from '../paths'
import type { AdminPage } from '../paths'
import { AdminBrand } from './AdminMark'
import { AdminLink } from './AdminLink'
import { usePath } from './use-path'

const ROW =
  'focus-visible:ring-ring/50 flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm outline-none focus-visible:ring-[3px] [&>svg]:size-[1.1rem] [&>svg]:shrink-0'
const IDLE = 'hover:bg-glass-fill'

/** Past this many, the rest is one tap away. */
const SHOWN = 5

function PageRow({ page, count }: { page: AdminPage; count?: number }) {
  const path = usePath()
  const here = path === page.to || path.startsWith(`${page.to}/`)
  return (
    <AdminLink
      to={page.to}
      aria-current={here ? 'page' : undefined}
      className={cn(
        ROW,
        here ? 'bg-month-band [&_svg]:text-primary font-semibold' : IDLE,
      )}
    >
      <page.icon aria-hidden />
      {page.label}{' '}
      {count ? (
        <span className="text-muted-foreground ml-auto text-xs font-semibold tabular-nums">
          {count}
        </span>
      ) : null}
    </AdminLink>
  )
}

/**
 * A computer's column (the owner, 2026-12-29: « Colonne utile », the first
 * one was « un peu vide »): the mark, the pages, who to help, the
 * settings. Its middle scrolls on a low window.
 */
export function Column() {
  const figures = useFigures().data
  const stuck =
    figures?.testers.filter((t) => needOf(t, figures.today) === 'help') ?? []
  const counts: Partial<Record<string, number>> = {
    [ADMIN_PATHS.testers]: figures?.testers.length,
    [ADMIN_PATHS.blocks]: figures?.blocks.length,
  }
  return (
    <aside className="flex w-52 shrink-0 flex-col p-3 max-md:hidden lg:w-60">
      <AdminLink
        to={ADMIN_PATHS.home}
        className="focus-visible:ring-ring/50 mb-4 flex h-14 shrink-0 items-center rounded-xl px-2 outline-none focus-visible:ring-[3px]"
      >
        <AdminBrand size="column" />
      </AdminLink>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        <nav aria-label="Navigation" className="space-y-0.5">
          {ADMIN_TABS.map((page) => (
            <PageRow key={page.to} page={page} count={counts[page.to]} />
          ))}
        </nav>
        {stuck.length > 0 && <ToHelp people={stuck} />}
      </div>
      <PageRow page={ADMIN_PAGES.settings} />
    </aside>
  )
}

const TO_HELP_ID = 'admin-to-help'

/** Who is stopped now, from any page: a tap opens their panel. */
function ToHelp({ people }: { people: readonly Tester[] }) {
  const rest = people.length - SHOWN
  return (
    <section aria-labelledby={TO_HELP_ID} className="mt-6">
      <h2
        id={TO_HELP_ID}
        className="text-muted-foreground mb-1 px-3 text-xs font-medium"
      >
        À aider
      </h2>
      <ul>
        {people.slice(0, SHOWN).map((t) => (
          <li key={t.id}>
            <PersonRow search={{ tester: t.id }}>
              <Avatar tester={t} />
              <span className="truncate">{t.name}</span>
            </PersonRow>
          </li>
        ))}
        {rest > 0 && (
          <li>
            <PersonRow>
              <span className="text-muted-foreground">
                et {rest} autre{rest > 1 ? 's' : ''}
              </span>
            </PersonRow>
          </li>
        )}
      </ul>
    </section>
  )
}

function PersonRow({
  search,
  children,
}: Pick<ComponentProps<typeof AdminLink>, 'search'> & {
  children: ReactNode
}) {
  return (
    <AdminLink
      to={ADMIN_PATHS.testers}
      search={search}
      className={cn(ROW, IDLE, 'px-2.5')}
    >
      {children}
    </AdminLink>
  )
}
