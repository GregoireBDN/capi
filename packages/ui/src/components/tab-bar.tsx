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
  /** Something waiting behind the tab (« À revoir »): a count beside the icon's corner, hidden at 0. */
  count?: number
  /** What the count counts, for screen readers (« opérations à revoir »). */
  countLabel?: string
  /** Something waiting, said without a number (« À faire », #949): a small dot off the icon's corner. Ignored while a count shows. */
  dot?: boolean
  /** What the dot means, for screen readers (« À faire »). */
  dotLabel?: string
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
 * The phone's navigation (#709, the owner's « C · Capsule flottante »,
 * refined after the App Store of iOS 26): a clear glass capsule
 * (`glass-lens`) floating near the bottom of the page, which scrolls under
 * it and shows through, blurred; five equal places, the current one on a
 * soft pill that slides there on a spring, the home indicator kept clear
 * (`env(safe-area-inset-bottom)`, the capsule sitting over its lower part
 * as Apple's does). Place it at the bottom of a positioned box over the
 * page's scrolling area; the page keeps its end clear of it. Give the
 * `nav` an `aria-label`. Marked as a bottom bar: toasts rise above it
 * (`toast-clearance`).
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
        '@container/tab-bar pointer-events-none absolute inset-x-0 bottom-0 z-20 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-12px))]',
        className,
      )}
      {...props}
    >
      <TabBarEdge />
      <ul
        data-sticky-bottom-bar
        className="glass-lens pointer-events-auto relative mx-auto grid h-[56px] w-[calc(100%-2.75rem)] max-w-[360px] grid-cols-5 items-center rounded-full px-[4px] @max-[22rem]/tab-bar:w-[calc(100%-1rem)] @max-[22rem]/tab-bar:px-[3px]"
      >
        {current >= 0 && (
          // The pill behind the current place, one fifth wide, moved by its slot.
          <span
            aria-hidden
            data-slot="tab-bar-pill"
            className="pointer-events-none absolute inset-y-[4px] left-[4px] w-[calc((100%-8px)/5)] @max-[22rem]/tab-bar:left-[3px] @max-[22rem]/tab-bar:w-[calc((100%-6px)/5)] transition-transform duration-[420ms] motion-reduce:transition-none"
            style={{
              transform: `translateX(${current * 100}%)`,
              transitionTimingFunction: SPRING_EASE,
              willChange: 'transform',
            }}
          >
            <span className="bg-glass-fill block size-full rounded-full" />
          </span>
        )}
        {items.map((child, index) => (
          <li
            key={index}
            className="relative flex h-full min-w-0 items-center justify-center"
          >
            {child}
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The edge's blur layers (#756): each one stronger than the one before (6px at most, the owner's « un petit peu moins flou »),
 * faded in a little lower, so the blur grows smoothly from nothing at the
 * top of the edge to its strongest at the bottom of the screen.
 */
const EDGE_LAYERS = [
  { blur: 0.5, from: 0, to: 30 },
  { blur: 1, from: 15, to: 45 },
  { blur: 2, from: 30, to: 60 },
  { blur: 4, from: 45, to: 75 },
  { blur: 6, from: 60, to: 90 },
] as const

/**
 * The page's edge under the bar (#756, as iOS 26 does behind its tab bar):
 * from the capsule's top to the bottom of the screen, never above it, what scrolls
 * there blurs more and more and fades into the background, so the capsule
 * reads on any content. Layers of growing blur, each faded in by a mask;
 * the background's tint alone where the glass is opaque
 * (`--glass-lens-blur` 0).
 */
function TabBarEdge() {
  return (
    <div
      aria-hidden
      data-slot="tab-bar-edge"
      className="pointer-events-none absolute inset-0"
    >
      {EDGE_LAYERS.map(({ blur, from, to }) => {
        const mask = `linear-gradient(to bottom, transparent ${from}%, black ${to}%)`
        return (
          <div
            key={blur}
            className="absolute inset-0"
            style={{
              backdropFilter: `blur(min(${blur}px, var(--glass-lens-blur)))`,
              WebkitBackdropFilter: `blur(min(${blur}px, var(--glass-lens-blur)))`,
              maskImage: mask,
              WebkitMaskImage: mask,
            }}
          />
        )
      })}
      <div
        className="absolute inset-0"
        style={{
          // An eased ramp: the tint creeps in, never a visible start.
          background:
            'linear-gradient(to bottom, transparent 0%, color-mix(in oklab, var(--background) 8%, transparent) 40%, color-mix(in oklab, var(--background) 30%, transparent) 75%, color-mix(in oklab, var(--background) 55%, transparent) 100%)',
        }}
      />
    </div>
  )
}

/**
 * Tab Bar Link
 * One place: its icon alone (26px; the owner's ask, 2026-12-05), its name
 * for screen readers only, the whole height of the capsule to the touch.
 * The current one, on the pill, has its icon in primary; the others are in
 * the text colour. Something waiting shows as a count just off the icon's
 * top-right corner, clear of its strokes (`NotificationCount`).
 */
function TabBarLink({
  icon,
  label,
  active = false,
  count,
  countLabel,
  dot = false,
  dotLabel,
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
        className="relative flex h-[26px] w-[44px] items-center justify-center [&_svg]:size-[26px] [&_svg]:shrink-0 [&_svg]:[stroke-width:2.1]"
      >
        {icon}
        {count !== undefined && count > 0 && (
          // Just off the icon's top-right corner, never over its strokes
          // (the owner saw the arrows hidden, 2026-12-05): its left edge
          // 11px right of the icon's centre, its middle on the icon's top; a 1px
          // ring, not 2px, and 3px sides, so the pill doesn't look swollen
          // (owner, 2026-12-05).
          <NotificationCount
            value={count}
            label={countLabel ?? ''}
            className="ring-glass-panel w-max translate-x-0 whitespace-nowrap px-[3px] ring-1"
            style={{ top: '0px', right: 'auto', left: 'calc(50% + 11px)' }}
          />
        )}
        {dot && !(count !== undefined && count > 0) && (
          // A quiet dot (#949): no number, the primary colour, where a
          // count would start, clear of the icon's strokes.
          <span
            data-slot="tab-bar-dot"
            className="pointer-events-none absolute top-0 left-[calc(50%+10px)]"
          >
            <span
              aria-hidden
              className="bg-primary ring-glass-panel block size-[0.45rem] rounded-full ring-1"
            />
            {dotLabel && <span className="sr-only">, {dotLabel}</span>}
          </span>
        )}
      </span>
      {/* Icons alone (the owner's ask, 2026-12-05): the name is for screen
       * readers and the link's accessible name. */}
      <span className="sr-only">{label}</span>
    </>
  )
  return (
    <Comp
      data-slot="tab-bar-link"
      data-active={active || undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group/tab text-foreground relative flex h-full min-h-[44px] w-full min-w-0 flex-col items-center justify-center rounded-full no-underline select-none',
        'data-active:text-primary transition-colors duration-200 motion-reduce:transition-none',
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
 * #709): a round solid key in the primary colour inside the capsule, 48px,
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
        'bg-primary text-primary-foreground glass-solid flex size-[48px] shrink-0 items-center justify-center rounded-full select-none [&_svg]:size-[24px] [&_svg]:[stroke-width:2.4]',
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
