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

/** An iOS-like spring: a slight overshoot (about 3%), then rest (#709). */
const SPRING = 'cubic-bezier(0.3,1.22,0.5,1)'
/** The same, spaced as CSS expects it in an inline style. */
const SPRING_EASE = SPRING.replaceAll(',', ', ')

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Tab Bar
 * The phone's navigation (#709, the owner's « C · Capsule flottante »): a
 * frosted capsule floating above the bottom of the page, which scrolls under
 * it; five equal places, a dot under the current one that slides there on
 * a spring, the home indicator kept clear (`env(safe-area-inset-bottom)`).
 * Place it at the bottom of a positioned box over the page's scrolling
 * area; the page keeps its end clear of it. Give the `nav` an `aria-label`.
 * Marked as a bottom bar: toasts rise above it (`toast-clearance`).
 */
function TabBar({ className, children, ...props }: TabBarProps) {
  const items = React.Children.toArray(children).filter(React.isValidElement)
  const current = items.findIndex(
    (item) => (item.props as { active?: boolean }).active === true,
  )
  return (
    <nav
      data-slot="tab-bar"
      className={cn(
        '@container/tab-bar pointer-events-none absolute inset-x-0 bottom-0 z-20 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        className,
      )}
      {...props}
    >
      <ul
        data-sticky-bottom-bar
        className="glass-panel pointer-events-auto relative mx-auto grid w-[calc(100%-2rem)] max-w-[360px] grid-cols-5 items-center rounded-full px-[4px] pt-[5px] pb-[7px] @max-[22rem]/tab-bar:w-[calc(100%-1rem)] @max-[22rem]/tab-bar:px-0"
      >
        {current >= 0 && (
          // The dot under the current place, one fifth wide, moved by its slot.
          <span
            aria-hidden
            data-slot="tab-bar-dot"
            className="pointer-events-none absolute bottom-[3px] left-[4px] flex w-[calc((100%-8px)/5)] justify-center @max-[22rem]/tab-bar:left-0 @max-[22rem]/tab-bar:w-1/5 transition-transform duration-[420ms] motion-reduce:transition-none"
            style={{
              transform: `translateX(${current * 100}%)`,
              transitionTimingFunction: SPRING_EASE,
              willChange: 'transform',
            }}
          >
            <span className="bg-primary size-[4px] rounded-full" />
          </span>
        )}
        {items.map((child, index) => (
          <li key={index} className="flex min-w-0 justify-center">
            {child}
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Tab Bar Link
 * One place: its icon, its name under it (11px; 10.5px and tighter where
 * the bar is narrower than 352px, so a fifth of the capsule at 320px holds
 * « Mouvements » whole), at least 44px to the touch. The current one is in
 * the text colour, semi-bold, its icon in primary, lifted 3px on the
 * spring. A count sits astride the icon's top-right corner
 * (`NotificationCount`).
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
        data-slot="tab-bar-icon"
        className="relative flex h-[24px] w-[44px] items-center justify-center [&_svg]:size-[21px] [&_svg]:shrink-0"
      >
        {/* One transition, both ways, on the compositor (`transform`,
         * `will-change`): the lift eases in and out on the spring and keeps
         * running while the next page renders, with no keyframe to snap
         * back from (#709). */}
        <span
          className={cn(
            'flex transition-[transform] duration-[420ms] will-change-transform motion-reduce:transition-none',
            '[&_svg]:transition-[color,stroke-width] [&_svg]:duration-200 motion-reduce:[&_svg]:transition-none',
            active &&
              '[transform:translateY(-3px)] [&_svg]:text-primary [&_svg]:[stroke-width:2.4]',
          )}
          style={{ transitionTimingFunction: SPRING_EASE }}
        >
          {icon}
        </span>
        {count !== undefined && count > 0 && (
          <NotificationCount
            value={count}
            label={countLabel ?? ''}
            radius="12px"
            className="ring-glass-panel"
          />
        )}
      </span>
      <span className="text-[11px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap @max-[22rem]/tab-bar:text-[10px] @max-[22rem]/tab-bar:tracking-[-0.045em] transition-[font-weight] duration-200 group-data-active/tab:font-semibold motion-reduce:transition-none">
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
        'group/tab text-glass-muted-foreground relative flex min-h-[44px] w-full min-w-0 flex-col items-center justify-center gap-[3px] rounded-control no-underline select-none',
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
 * #709): a round solid key in the primary colour inside the capsule, 42px,
 * its shadow of its own colour (`glass-solid`), named for screen readers
 * only. Its icon turns a quarter on a spring into a ✕ while what it opens
 * is open (`aria-expanded`).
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
        'bg-primary text-primary-foreground glass-solid flex size-[42px] shrink-0 items-center justify-center rounded-full select-none [&_svg]:size-[22px]',
        '[&_svg]:transition-transform [&_svg]:duration-[320ms] [&_svg]:ease-[cubic-bezier(0.34,1.4,0.64,1)] aria-expanded:[&_svg]:rotate-45 motion-reduce:[&_svg]:transition-none',
        'hover:bg-primary/90 transition-transform active:scale-95',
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
