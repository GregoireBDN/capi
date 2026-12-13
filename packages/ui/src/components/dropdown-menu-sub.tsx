'use client'

import { ChevronRightIcon } from 'lucide-react'
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/** The sub-menus of `dropdown-menu.tsx`, exported from there. */

type DropdownMenuSubProps = React.ComponentProps<
  typeof DropdownMenuPrimitive.Sub
>
type DropdownMenuSubTriggerProps = React.ComponentProps<
  typeof DropdownMenuPrimitive.SubTrigger
> & {
  /** Indent the sub trigger */
  inset?: boolean
}
type DropdownMenuSubContentProps = React.ComponentProps<
  typeof DropdownMenuPrimitive.SubContent
>

/* ============================================================================
 * DROPDOWN MENU SUB
 * ========================================================================= */

function DropdownMenuSub({ ...props }: DropdownMenuSubProps) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />
}

/* ============================================================================
 * DROPDOWN MENU SUB TRIGGER
 * ========================================================================= */

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: DropdownMenuSubTriggerProps) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        [
          // Layout
          'flex items-center gap-1.5',
          // Touch screens: 44px-high rows
          'pointer-coarse:min-h-11',

          // Spacing
          'px-1.5 py-1',

          // Styling
          'rounded-control',

          // Typography
          'text-sm',

          // Interactivity
          'cursor-default outline-hidden select-none',

          // Focus states
          'focus:bg-accent focus:text-accent-foreground',
          'not-data-[variant=destructive]:focus:**:text-accent-foreground',

          // Inset variant
          'data-inset:pl-7',

          // Open state
          'data-open:bg-accent data-open:text-accent-foreground',

          // Icon styling
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
          "[&_svg:not([class*='size-'])]:size-4",
        ].join(' '),
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4" />
    </DropdownMenuPrimitive.SubTrigger>
  )
}

/* ============================================================================
 * DROPDOWN MENU SUB CONTENT
 * ========================================================================= */

function DropdownMenuSubContent({
  className,
  ...props
}: DropdownMenuSubContentProps) {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      className={cn(
        [
          // Z-index
          'z-50',

          // Sizing
          'min-w-[96px]',

          // Transform origin for animations
          'origin-(--radix-dropdown-menu-content-transform-origin)',

          // Overflow
          'overflow-hidden',

          // Styling
          'glass-panel rounded-card p-1.5',
          'text-popover-foreground',

          // Transitions
          'duration-100',

          // Slide animations based on side
          'data-[side=bottom]:slide-in-from-top-2',
          'data-[side=left]:slide-in-from-right-2',
          'data-[side=right]:slide-in-from-left-2',
          'data-[side=top]:slide-in-from-bottom-2',

          // Open animations
          'data-open:animate-in',
          'data-open:fade-in-0',
          'data-open:zoom-in-95',

          // Close animations
          'data-closed:animate-out',
          'data-closed:fade-out-0',
          'data-closed:zoom-out-95',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

export {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  type DropdownMenuSubContentProps,
  type DropdownMenuSubProps,
  type DropdownMenuSubTriggerProps,
}
