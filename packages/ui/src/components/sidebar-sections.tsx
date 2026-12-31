'use client'

import { Slot } from 'radix-ui'
import * as React from 'react'

import { Input } from './input'
import { Separator } from './separator'
import { cn } from '../lib/utils'

import {
  type SidebarInputProps,
  type SidebarHeaderProps,
  type SidebarFooterProps,
  type SidebarSeparatorProps,
  type SidebarContentProps,
  type SidebarGroupProps,
  type SidebarGroupLabelProps,
  type SidebarGroupActionProps,
  type SidebarGroupContentProps,
} from './sidebar-context'

/**
 * Sidebar Input
 * Styled input field for sidebar (e.g., search)
 * Compact height and transparent shadow
 */
function SidebarInput({ className, ...props }: SidebarInputProps) {
  return (
    <Input
      data-slot="sidebar-input"
      data-sidebar="input"
      className={cn(
        [
          // Layout
          'h-8 w-full',

          // Styling
          'bg-background shadow-none',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Header
 * Header section for sidebar (e.g., logo, title)
 */
function SidebarHeader({ className, ...props }: SidebarHeaderProps) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn(
        [
          // Layout
          'flex flex-col',

          // Spacing
          'gap-2 p-2',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Footer
 * Footer section for sidebar (e.g., user profile, settings)
 */
function SidebarFooter({ className, ...props }: SidebarFooterProps) {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn(
        [
          // Layout
          'flex flex-col',

          // Spacing
          'gap-2 p-2',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Separator
 * Horizontal separator line within sidebar
 */
function SidebarSeparator({ className, ...props }: SidebarSeparatorProps) {
  return (
    <Separator
      data-slot="sidebar-separator"
      data-sidebar="separator"
      className={cn(
        [
          // Layout: as wide as the menu buttons. `Separator` sets
          // `data-[orientation=horizontal]:w-full`, which a plain `w-auto`
          // doesn't beat: the line ran past the sidebar's edge.
          'mx-2 data-[orientation=horizontal]:w-auto',

          // Styling
          'bg-sidebar-border',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Which ends of a vertical scroller have content scrolled out of view, kept up
 * to date on scroll and on resize (of the scroller and of its content).
 */
function useVerticalOverflow(scroller: HTMLDivElement | null) {
  const [overflow, setOverflow] = React.useState({ top: false, bottom: false })

  React.useEffect(() => {
    if (!scroller) return
    const update = () => {
      const max = scroller.scrollHeight - scroller.clientHeight
      const next = {
        top: scroller.scrollTop > 1,
        bottom: scroller.scrollTop < max - 1,
      }
      setOverflow((prev) =>
        prev.top === next.top && prev.bottom === next.bottom ? prev : next,
      )
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(scroller)
    for (const child of scroller.children) observer?.observe(child)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [scroller])

  return overflow
}

/**
 * Sidebar Content
 * Scrollable content area of sidebar, between the header and the footer.
 * When the entries don't fit (e.g. a phone held sideways), a fade on the
 * clipped edge(s) alone shows that the menu scrolls: no scrollbar, a grey
 * strip beside the entries (the owner, 2026-12-31). `--sidebar-fade` is the
 * colour behind the column where it is not the sidebar's own.
 * Automatically hides overflow in collapsed icon mode
 */
function SidebarContent({ className, ref, ...props }: SidebarContentProps) {
  const [scroller, setScroller] = React.useState<HTMLDivElement | null>(null)
  const overflow = useVerticalOverflow(scroller)
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      setScroller(node)
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )
  const fade =
    'pointer-events-none absolute inset-x-0 z-10 h-8 from-[var(--sidebar-fade,var(--sidebar))] to-transparent transition-opacity motion-reduce:transition-none group-data-[collapsible=icon]:hidden'

  return (
    <div
      data-slot="sidebar-content-frame"
      className="relative flex min-h-0 flex-1 flex-col"
    >
      <div
        ref={setRefs}
        data-slot="sidebar-content"
        data-sidebar="content"
        data-overflow-top={overflow.top || undefined}
        data-overflow-bottom={overflow.bottom || undefined}
        className={cn(
          [
            // Layout
            'flex min-h-0 flex-1 flex-col',

            // Spacing
            'gap-0',

            // Scrolling
            'overflow-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',

            // Collapsed Icon Mode
            'group-data-[collapsible=icon]:overflow-hidden',
          ].join(' '),
          className,
        )}
        {...props}
      />
      <div
        aria-hidden
        data-slot="sidebar-content-fade"
        className={cn(
          fade,
          'top-0 bg-gradient-to-b',
          overflow.top ? 'opacity-100' : 'opacity-0',
        )}
      />
      <div
        aria-hidden
        data-slot="sidebar-content-fade"
        className={cn(
          fade,
          'bottom-0 bg-gradient-to-t',
          overflow.bottom ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  )
}

/**
 * Sidebar Group
 * Container for related sidebar items
 */
function SidebarGroup({ className, ...props }: SidebarGroupProps) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn(
        [
          // Positioning
          'relative',

          // Layout
          'flex w-full min-w-0 flex-col',

          // Spacing
          'p-2',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Group Label
 * Header label for a sidebar group
 * Hides in collapsed icon mode with opacity/margin animation
 */
function SidebarGroupLabel({
  className,
  asChild = false,
  ...props
}: SidebarGroupLabelProps) {
  const Comp = asChild ? Slot.Root : 'div'

  return (
    <Comp
      data-slot="sidebar-group-label"
      data-sidebar="group-label"
      className={cn(
        [
          // Layout
          'flex h-8 shrink-0 items-center',

          // Styling
          'rounded-md',

          // Spacing
          'px-2',

          // Typography
          'text-xs font-medium text-glass-muted-foreground',

          // Focus States
          'ring-sidebar-ring outline-hidden',
          'focus-visible:ring-2',

          // Transitions
          'transition-[margin,opacity] duration-200 ease-linear',

          // Collapsed Icon Mode
          'group-data-[collapsible=icon]:-mt-8',
          'group-data-[collapsible=icon]:opacity-0',

          // Icon Styling
          '[&>svg]:size-4',
          '[&>svg]:shrink-0',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Group Action
 * Action button for a sidebar group (e.g., add, collapse)
 * Positioned absolutely in top-right corner
 */
function SidebarGroupAction({
  className,
  asChild = false,
  ...props
}: SidebarGroupActionProps) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="sidebar-group-action"
      data-sidebar="group-action"
      className={cn(
        [
          // Positioning
          'absolute top-3.5 right-3',

          // Layout
          'flex aspect-square w-5 items-center justify-center',

          // Styling
          'rounded-md',

          // Spacing
          'p-0',

          // Typography
          'text-sidebar-foreground',

          // Focus States
          'ring-sidebar-ring outline-hidden',
          'focus-visible:ring-2',

          // Hover States
          'hover:bg-sidebar-accent',
          'hover:text-sidebar-accent-foreground',

          // Expanded Clickable Area
          'after:absolute after:-inset-2',
          'md:after:hidden',

          // Transitions
          'transition-transform',

          // Collapsed Icon Mode
          'group-data-[collapsible=icon]:hidden',

          // Icon Styling
          '[&>svg]:size-4',
          '[&>svg]:shrink-0',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Group Content
 * Content wrapper for sidebar group items
 */
function SidebarGroupContent({
  className,
  ...props
}: SidebarGroupContentProps) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn(
        [
          // Layout
          'w-full',

          // Typography
          'text-sm',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

export {
  SidebarInput,
  SidebarHeader,
  SidebarFooter,
  SidebarSeparator,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupAction,
  SidebarGroupContent,
}
