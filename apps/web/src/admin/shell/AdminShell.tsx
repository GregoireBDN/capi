import { TabBar, TabBarLink } from '@capi/ui'
import type { CSSProperties, ReactNode } from 'react'
import {
  APP_SCROLL_ID,
  EnvironmentStrip,
  PageActionsSlotProvider,
  PageEdge,
} from '#/components/app-shell'
import { useAppEnvironment } from '#/lib/app-environment'
import { useNewFeedbackCount } from '../feedback/queries'
import { ADMIN_HEADER, ADMIN_PATHS, ADMIN_TABS } from '../paths'
import { AdminBrand } from './AdminMark'
import { AdminLink } from './AdminLink'
import { Column } from './Column'
import { useIsOn } from './use-path'

/** A phone's header: the mark, the messages, the wheel. */
function PhoneHeader() {
  const isOn = useIsOn()
  return (
    <header
      data-app-header
      className="bg-background sticky top-0 z-20 flex h-[52px] shrink-0 items-center px-3 md:hidden"
    >
      <AdminLink
        to={ADMIN_PATHS.home}
        // It leaves for the page's folded title, as Capi's (`globals.css`).
        data-app-name
        className="flex h-11 items-center rounded-lg px-1"
      >
        <AdminBrand size="header" />
      </AdminLink>
      <nav aria-label="Autres pages" data-app-keys className="ml-auto flex">
        {ADMIN_HEADER.map(({ to, label, icon: Icon }) => (
          <AdminLink
            key={to}
            to={to}
            aria-label={label}
            aria-current={isOn(to) ? 'page' : undefined}
            // The room of a second key is kept beside a folded title.
            data-head-key={to === ADMIN_PATHS.settings ? 'eye' : 'search'}
            className="text-muted-foreground aria-[current=page]:text-primary focus-visible:ring-ring/50 grid size-11 place-items-center rounded-full outline-none focus-visible:ring-[3px]"
          >
            <Icon aria-hidden className="size-[1.2rem]" />
          </AdminLink>
        ))}
      </nav>
    </header>
  )
}

function Tabs() {
  const isOn = useIsOn()
  const fresh = useNewFeedbackCount()
  if (ADMIN_TABS.length < 2) return null
  return (
    <TabBar aria-label="Navigation" className="md:hidden">
      {ADMIN_TABS.map(({ to, label, icon: Icon }) => (
        <TabBarLink
          key={to}
          asChild
          icon={<Icon aria-hidden />}
          label={label}
          active={isOn(to)}
          count={to === ADMIN_PATHS.feedback ? fresh : 0}
          countLabel="nouveaux retours"
        >
          <AdminLink to={to} />
        </TabBarLink>
      ))}
    </TabBar>
  )
}

/**
 * The admin site's frame (#1682), in Capi's look: a column on a computer,
 * the header and the floating tab bar on a phone; only the page scrolls
 * (#418).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const environment = useAppEnvironment()
  return (
    <div
      data-app-shell
      className="flex min-h-0 flex-1 flex-col md:bg-(--chrome-surface)"
      style={
        {
          '--env-strip': environment === 'production' ? '0px' : '1.5rem',
        } as CSSProperties
      }
    >
      <PageActionsSlotProvider>
        <EnvironmentStrip environment={environment} />
        <PhoneHeader />
        <div className="flex min-h-0 min-w-0 flex-1">
          <Column />
          <div className="bg-background md:shadow-glass-sm relative flex min-h-0 min-w-0 flex-1 flex-col md:my-2 md:mr-2 md:overflow-hidden md:rounded-3xl">
            <div
              id={APP_SCROLL_ID}
              data-scroll-restoration-id={APP_SCROLL_ID}
              className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain max-md:-mt-(--app-header) max-md:scroll-pt-(--app-header) max-md:pt-(--app-header)"
            >
              <main
                id="main-content"
                tabIndex={-1}
                className="mx-auto w-full max-w-5xl px-4 pt-2.5 pb-[calc(2.5rem+var(--page-safe-bottom))] outline-none sm:px-6 md:pt-5"
              >
                {children}
              </main>
            </div>
            <PageEdge />
            <Tabs />
          </div>
        </div>
      </PageActionsSlotProvider>
    </div>
  )
}
