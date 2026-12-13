'use client'

import { Slot } from 'radix-ui'
import * as React from 'react'

import { Skeleton } from './skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip'
import { cn } from '../lib/utils'

import {
  type SidebarMenuProps,
  type SidebarMenuItemProps,
  type SidebarMenuButtonProps,
  type SidebarMenuActionProps,
  type SidebarMenuBadgeProps,
  type SidebarMenuSkeletonProps,
  type SidebarMenuSubProps,
  type SidebarMenuSubItemProps,
  type SidebarMenuSubButtonProps,
  useSidebar,
  sidebarMenuButtonVariants,
} from './sidebar-context'

/**
 * Sidebar Menu
 * List container for sidebar menu items
 */
function SidebarMenu({ className, ...props }: SidebarMenuProps) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn(
        [
          // Layout
          'flex w-full min-w-0 flex-col',

          // Spacing
          'gap-0',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Item
 * Individual menu item wrapper
 * Groups menu button, actions, and badges
 */
function SidebarMenuItem({ className, ...props }: SidebarMenuItemProps) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn(
        [
          // Grouping & Positioning
          'group/menu-item relative',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Button
 * Clickable menu item button
 * Supports tooltip in collapsed icon mode
 * Can be rendered as any element via asChild prop
 */
function SidebarMenuButton({
  asChild = false,
  isActive = false,
  variant = 'default',
  size = 'default',
  tooltip,
  className,
  ...props
}: SidebarMenuButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  const { isMobile, state } = useSidebar()

  const button = (
    <Comp
      data-slot="sidebar-menu-button"
      data-sidebar="menu-button"
      data-size={size}
      // Omit when inactive: Tailwind's `data-active:` variant matches presence.
      data-active={isActive || undefined}
      className={cn(sidebarMenuButtonVariants({ variant, size }), className)}
      {...props}
    />
  )

  if (!tooltip) {
    return button
  }

  if (typeof tooltip === 'string') {
    tooltip = {
      children: tooltip,
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent
        side="right"
        align="center"
        hidden={state !== 'collapsed' || isMobile}
        {...tooltip}
      />
    </Tooltip>
  )
}

/**
 * Sidebar Menu Action
 * Action button for a menu item (e.g., settings, delete)
 * Positioned absolutely in top-right corner
 * Optional showOnHover for cleaner UI
 */
function SidebarMenuAction({
  className,
  asChild = false,
  showOnHover = false,
  ...props
}: SidebarMenuActionProps) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="sidebar-menu-action"
      data-sidebar="menu-action"
      className={cn(
        [
          // Positioning
          'absolute top-1.5 right-1',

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

          // Peer States
          'peer-hover/menu-button:text-sidebar-accent-foreground',
          'peer-data-active/menu-button:text-sidebar-accent-foreground',

          // Peer Size States (Top Positioning)
          'peer-data-[size=default]/menu-button:top-1.5',
          'peer-data-[size=lg]/menu-button:top-2.5',
          'peer-data-[size=sm]/menu-button:top-1',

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

          // Show on Hover
          showOnHover &&
            [
              'md:opacity-0',
              'group-hover/menu-item:opacity-100',
              'group-focus-within/menu-item:opacity-100',
              'aria-expanded:opacity-100',
            ].join(' '),
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Badge
 * Badge indicator for menu items (e.g., count, status)
 * Positioned absolutely in top-right corner
 */
function SidebarMenuBadge({ className, ...props }: SidebarMenuBadgeProps) {
  return (
    <div
      data-slot="sidebar-menu-badge"
      data-sidebar="menu-badge"
      className={cn(
        [
          // Positioning
          'absolute right-1',

          // Layout
          'flex h-5 min-w-5 items-center justify-center',

          // Interactivity
          'pointer-events-none',

          // Styling
          'rounded-md',

          // Spacing
          'px-1',

          // Typography
          'text-xs font-medium text-sidebar-foreground tabular-nums',

          // User Selection
          'select-none',

          // Peer States
          'peer-hover/menu-button:text-sidebar-accent-foreground',
          'peer-data-active/menu-button:text-sidebar-accent-foreground',

          // Peer Size States (Top Positioning)
          'peer-data-[size=default]/menu-button:top-1.5',
          'peer-data-[size=lg]/menu-button:top-2.5',
          'peer-data-[size=sm]/menu-button:top-1',

          // Collapsed Icon Mode
          'group-data-[collapsible=icon]:hidden',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Skeleton
 * Loading placeholder for menu items
 * Random width between 50-90% for realistic effect
 */
function SidebarMenuSkeleton({
  className,
  showIcon = false,
  ...props
}: SidebarMenuSkeletonProps) {
  // Random width between 50 to 90%
  const [width] = React.useState(() => {
    return `${Math.floor(Math.random() * 40) + 50}%`
  })

  return (
    <div
      data-slot="sidebar-menu-skeleton"
      data-sidebar="menu-skeleton"
      className={cn(
        [
          // Layout
          'flex h-8 items-center gap-2',

          // Styling
          'rounded-md',

          // Spacing
          'px-2',
        ].join(' '),
        className,
      )}
      {...props}
    >
      {showIcon && (
        <Skeleton
          className="size-4 rounded-md"
          data-sidebar="menu-skeleton-icon"
        />
      )}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={
          {
            '--skeleton-width': width,
          } as React.CSSProperties
        }
      />
    </div>
  )
}

/**
 * Sidebar Menu Sub
 * Nested submenu container
 * Indented with left border indicator
 */
function SidebarMenuSub({ className, ...props }: SidebarMenuSubProps) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className={cn(
        [
          // Layout
          'flex min-w-0 translate-x-px flex-col',

          // Spacing
          'mx-3.5 gap-1',
          'px-2.5 py-0.5',

          // Styling
          'border-l border-sidebar-border',

          // Collapsed Icon Mode
          'group-data-[collapsible=icon]:hidden',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Sub Item
 * Individual submenu item wrapper
 */
function SidebarMenuSubItem({ className, ...props }: SidebarMenuSubItemProps) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      data-sidebar="menu-sub-item"
      className={cn(
        [
          // Grouping & Positioning
          'group/menu-sub-item relative',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Menu Sub Button
 * Clickable submenu item button
 * Slightly smaller than main menu buttons
 */
function SidebarMenuSubButton({
  asChild = false,
  size = 'md',
  isActive = false,
  className,
  ...props
}: SidebarMenuSubButtonProps) {
  const Comp = asChild ? Slot.Root : 'a'

  return (
    <Comp
      data-slot="sidebar-menu-sub-button"
      data-sidebar="menu-sub-button"
      data-size={size}
      // Omit when inactive: Tailwind's `data-active:` variant matches presence.
      data-active={isActive || undefined}
      className={cn(
        [
          // Layout
          'flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden',

          // Styling
          'rounded-md',

          // Spacing
          'px-2',

          // Typography
          'text-sidebar-foreground',

          // Focus States
          'ring-sidebar-ring outline-hidden',
          'focus-visible:ring-2',

          // Hover States
          'hover:bg-sidebar-accent',
          'hover:text-sidebar-accent-foreground',

          // Active States
          'active:bg-sidebar-accent',
          'active:text-sidebar-accent-foreground',

          // Data States
          'data-active:bg-sidebar-accent',
          'data-active:text-sidebar-accent-foreground',

          // Disabled States
          'disabled:pointer-events-none',
          'disabled:opacity-50',
          'aria-disabled:pointer-events-none',
          'aria-disabled:opacity-50',

          // Size Variants
          'data-[size=md]:text-sm',
          'data-[size=sm]:text-xs',

          // Collapsed Icon Mode
          'group-data-[collapsible=icon]:hidden',

          // Text Truncation
          '[&>span:last-child]:truncate',

          // Icon Styling
          '[&>svg]:size-4',
          '[&>svg]:shrink-0',
          '[&>svg]:text-sidebar-accent-foreground',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

export {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
}
