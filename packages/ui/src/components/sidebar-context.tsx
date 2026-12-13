'use client'

import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { Button } from './button'
import { Input } from './input'
import { Separator } from './separator'
import { TooltipContent } from './tooltip'

/* ============================================================================
 * CONSTANTS
 * ========================================================================= */

const SIDEBAR_COOKIE_NAME = 'sidebar_state'
// One year: hiding the sidebar is a lasting preference, not a session one.
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365
const SIDEBAR_WIDTH = '16rem'
const SIDEBAR_WIDTH_MOBILE = '18rem'
const SIDEBAR_WIDTH_ICON = '3rem'
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type SidebarState = 'expanded' | 'collapsed'
type SidebarSide = 'left' | 'right'
type SidebarVariant = 'sidebar' | 'floating' | 'inset'
type SidebarCollapsible = 'offcanvas' | 'icon' | 'none'

type SidebarContextProps = {
  state: SidebarState
  open: boolean
  setOpen: (open: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
}

type SidebarProviderProps = React.ComponentProps<'div'> & {
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

type SidebarProps = React.ComponentProps<'div'> & {
  side?: SidebarSide
  variant?: SidebarVariant
  collapsible?: SidebarCollapsible
}

type SidebarTriggerProps = React.ComponentProps<typeof Button>
type SidebarRailProps = React.ComponentProps<'button'>
type SidebarInsetProps = React.ComponentProps<'main'>
type SidebarInputProps = React.ComponentProps<typeof Input>
type SidebarHeaderProps = React.ComponentProps<'div'>
type SidebarFooterProps = React.ComponentProps<'div'>
type SidebarSeparatorProps = React.ComponentProps<typeof Separator>
type SidebarContentProps = React.ComponentProps<'div'>
type SidebarGroupProps = React.ComponentProps<'div'>

type SidebarGroupLabelProps = React.ComponentProps<'div'> & {
  asChild?: boolean
}

type SidebarGroupActionProps = React.ComponentProps<'button'> & {
  asChild?: boolean
}

type SidebarGroupContentProps = React.ComponentProps<'div'>
type SidebarMenuProps = React.ComponentProps<'ul'>
type SidebarMenuItemProps = React.ComponentProps<'li'>

type SidebarMenuButtonProps = React.ComponentProps<'button'> & {
  asChild?: boolean
  isActive?: boolean
  tooltip?: string | React.ComponentProps<typeof TooltipContent>
} & VariantProps<typeof sidebarMenuButtonVariants>

type SidebarMenuActionProps = React.ComponentProps<'button'> & {
  asChild?: boolean
  showOnHover?: boolean
}

type SidebarMenuBadgeProps = React.ComponentProps<'div'>

type SidebarMenuSkeletonProps = React.ComponentProps<'div'> & {
  showIcon?: boolean
}

type SidebarMenuSubProps = React.ComponentProps<'ul'>
type SidebarMenuSubItemProps = React.ComponentProps<'li'>

type SidebarMenuSubButtonProps = React.ComponentProps<'a'> & {
  asChild?: boolean
  size?: 'sm' | 'md'
  isActive?: boolean
}

/* ============================================================================
 * CONTEXT
 * ========================================================================= */

/**
 * Sidebar Context
 * Provides sidebar state and controls to all child components
 */
const SidebarContext = React.createContext<SidebarContextProps | null>(null)

/**
 * useSidebar Hook
 * Access sidebar state and controls
 * Must be used within a SidebarProvider
 */
function useSidebar() {
  const context = React.useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.')
  }

  return context
}

/* ============================================================================
 * VARIANTS (CVA)
 * ========================================================================= */

/**
 * Sidebar Menu Button Variants
 * Styles for sidebar navigation buttons
 * - default: Standard sidebar item
 * - outline: Item with border and shadow
 */
const sidebarMenuButtonVariants = cva(
  [
    // Grouping & Peering
    'peer/menu-button group/menu-button',

    // Layout
    'flex w-full items-center gap-2 overflow-hidden',

    // Styling
    'rounded-md',

    // Spacing
    'p-2',

    // Typography
    'text-left text-sm',

    // Focus States
    'ring-sidebar-ring outline-hidden',
    'focus-visible:ring-2',

    // Transitions
    'transition-[width,height,padding]',

    // Hover States
    'hover:bg-sidebar-accent',
    'hover:text-sidebar-accent-foreground',

    // Active States
    'active:bg-sidebar-accent',
    'active:text-sidebar-accent-foreground',

    // Data States
    'data-open:hover:bg-sidebar-accent',
    'data-open:hover:text-sidebar-accent-foreground',
    'data-active:bg-sidebar-accent',
    'data-active:font-medium',
    'data-active:text-sidebar-accent-foreground',

    // Disabled States
    'disabled:pointer-events-none',
    'disabled:opacity-50',
    'aria-disabled:pointer-events-none',
    'aria-disabled:opacity-50',

    // Group Data States (Collapsed Icon Mode)
    'group-data-[collapsible=icon]:size-8!',
    'group-data-[collapsible=icon]:p-2!',

    // Group Has Data States (Menu Action)
    'group-has-data-[sidebar=menu-action]/menu-item:pr-8',

    // Icon Styling
    '[&_svg]:size-4',
    '[&_svg]:shrink-0',

    // Text Truncation
    '[&>span:last-child]:truncate',
  ].join(' '),
  {
    variants: {
      variant: {
        default: [
          'hover:bg-sidebar-accent',
          'hover:text-sidebar-accent-foreground',
        ].join(' '),

        outline: [
          'bg-background',
          'shadow-[0_0_0_1px_hsl(var(--sidebar-border))]',
          'hover:bg-sidebar-accent',
          'hover:text-sidebar-accent-foreground',
          'hover:shadow-[0_0_0_1px_hsl(var(--sidebar-accent))]',
        ].join(' '),
      },
      size: {
        default: 'h-8 text-sm',

        sm: 'h-7 text-xs',

        lg: ['h-12 text-sm', 'group-data-[collapsible=icon]:p-0!'].join(' '),
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export {
  SIDEBAR_COOKIE_NAME,
  SIDEBAR_COOKIE_MAX_AGE,
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_MOBILE,
  SIDEBAR_WIDTH_ICON,
  SIDEBAR_KEYBOARD_SHORTCUT,
  type SidebarState,
  type SidebarSide,
  type SidebarVariant,
  type SidebarCollapsible,
  type SidebarContextProps,
  type SidebarProviderProps,
  type SidebarProps,
  type SidebarTriggerProps,
  type SidebarRailProps,
  type SidebarInsetProps,
  type SidebarInputProps,
  type SidebarHeaderProps,
  type SidebarFooterProps,
  type SidebarSeparatorProps,
  type SidebarContentProps,
  type SidebarGroupProps,
  type SidebarGroupLabelProps,
  type SidebarGroupActionProps,
  type SidebarGroupContentProps,
  type SidebarMenuProps,
  type SidebarMenuItemProps,
  type SidebarMenuButtonProps,
  type SidebarMenuActionProps,
  type SidebarMenuBadgeProps,
  type SidebarMenuSkeletonProps,
  type SidebarMenuSubProps,
  type SidebarMenuSubItemProps,
  type SidebarMenuSubButtonProps,
  SidebarContext,
  useSidebar,
  sidebarMenuButtonVariants,
}
