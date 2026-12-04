import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'
import { NotificationCount } from './notification-badge'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type TabBarProps = React.ComponentProps<'nav'>

type TabBarLinkProps = Omit<React.ComponentProps<'a'>, 'children'> & {
  /** The tab's icon (a lucide icon element). */
  icon: React.ReactNode
  /** The tab's name, always shown under its icon. */
  label: string
  /** The page shown, or one reached from this tab: light blue, `aria-current`. */
  active?: boolean
  /** Something waiting behind the tab (« À revoir »): a count on the icon, hidden at 0. */
  count?: number
  /** What the count counts, for screen readers (« opérations à revoir »). */
  countLabel?: string
  /** Render the child (e.g. a router `Link`) instead of an `<a>`. */
  asChild?: boolean
  children?: React.ReactElement
}

type TabBarActionProps = Omit<React.ComponentProps<'button'>, 'children'> & {
  /** The action's icon (a lucide icon element, usually `PlusIcon`). */
  icon: React.ReactNode
  /** Accessible name of the action (« Ajouter »): no text is shown. */
  label: string
}

/* ============================================================================
 * STYLE
 * ========================================================================= */

/**
 * The icon's pill: 32px high, as wide as a thumb. The current tab fills it
 * with `--month-band`, the light blue of the month's tab and of the
 * sidebar's current page (#505); its icon turns primary.
 */
const PILL =
  'relative flex h-[32px] w-[56px] items-center justify-center rounded-full transition-colors [&_svg]:size-[22px] [&_svg]:shrink-0'

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Tab Bar
 * The phone's navigation at the bottom of the screen (#709, the owner's
 * « B · Le + au centre »): chrome glass like the header, its shadow above,
 * five equal places, the home indicator kept clear
 * (`env(safe-area-inset-bottom)`). Give the `nav` an `aria-label`. It sits
 * in the layout's flow, under the page's scrolling area, never over it.
 * Marked as a bottom bar: toasts rise above it (`toast-clearance`).
 */
function TabBar({ className, children, ...props }: TabBarProps) {
  return (
    <nav
      data-slot="tab-bar"
      data-sticky-bottom-bar
      className={cn(
        'glass-chrome-bottom @container/tab-bar relative z-20 shrink-0 px-0.5 pt-1.5 pb-[max(0.25rem,env(safe-area-inset-bottom))]',
        className,
      )}
      {...props}
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-start">
        {React.Children.map(children, (child) =>
          child ? (
            <li className="flex min-w-0 justify-center">{child}</li>
          ) : null,
        )}
      </ul>
    </nav>
  )
}

/**
 * Tab Bar Link
 * One place: its icon in a pill, its name under it (11px, 10.5px and tighter
 * where the bar is narrower than 352px, so a fifth of 320px holds
 * « Mouvements » whole), at least 44px to the touch. A count
 * sits astride the pill's top-right corner (`NotificationCount`).
 */
function TabBarLink({
  icon,
  label,
  active = false,
  count,
  countLabel,
  asChild = false,
  className,
  children,
  ...props
}: TabBarLinkProps) {
  const Comp = asChild ? Slot.Root : 'a'
  const content = (
    <>
      <span
        data-slot="tab-bar-pill"
        className={cn(
          PILL,
          'group-hover/tab:bg-glass-fill',
          'group-data-active/tab:bg-month-band group-data-active/tab:[&_svg]:text-primary',
        )}
      >
        {icon}
        {count !== undefined && count > 0 && (
          <NotificationCount
            value={count}
            label={countLabel ?? ''}
            radius="16px"
            className="ring-glass-chrome"
          />
        )}
      </span>
      <span className="text-[11px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap @max-[22rem]/tab-bar:text-[10.5px] @max-[22rem]/tab-bar:tracking-[-0.025em] group-data-active/tab:font-semibold">
        {label}
      </span>
    </>
  )
  return (
    <Comp
      data-slot="tab-bar-link"
      data-active={active || undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group/tab text-glass-muted-foreground relative flex min-h-11 w-full min-w-0 flex-col items-center gap-1 rounded-control pb-1 no-underline select-none',
        'data-active:text-foreground',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
        className,
      )}
      {...props}
    >
      {asChild && children
        ? React.cloneElement(children, undefined, content)
        : content}
    </Comp>
  )
}

/**
 * Tab Bar Action
 * The place in the middle that acts instead of navigating (the « + »,
 * #709): a round solid key in the primary colour, 48px, its shadow of its
 * own colour (`glass-solid`), named for screen readers only.
 */
function TabBarAction({
  icon,
  label,
  className,
  type = 'button',
  ...props
}: TabBarActionProps) {
  return (
    <button
      data-slot="tab-bar-action"
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'bg-primary text-primary-foreground glass-solid flex size-[48px] shrink-0 items-center justify-center rounded-full select-none [&_svg]:size-[26px]',
        'hover:bg-primary/90 active:translate-y-px active:shadow-none',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { TabBar, TabBarAction, TabBarLink }
export type { TabBarActionProps, TabBarLinkProps, TabBarProps }
