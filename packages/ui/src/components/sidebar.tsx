'use client'

import * as React from 'react'

import { Button } from './button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './sheet'
import { useIsMobile } from '../hooks/use-mobile'
import { cn } from '../lib/utils'
import { PanelLeftIcon } from 'lucide-react'

import {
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
  sidebarMenuButtonVariants,
  useSidebar,
} from './sidebar-context'
import {
  SidebarInput,
  SidebarHeader,
  SidebarFooter,
  SidebarSeparator,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupAction,
  SidebarGroupContent,
} from './sidebar-sections'
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from './sidebar-menu'

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Sidebar Provider
 * Root provider for sidebar functionality
 * Manages sidebar state (open/collapsed) and mobile responsiveness
 * Persists state to cookies and provides keyboard shortcut (Cmd/Ctrl+B)
 */
function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = React.useState(false)

  // Internal state management with external control support
  const [_open, _setOpen] = React.useState(defaultOpen)
  const open = openProp ?? _open
  const setOpen = React.useCallback(
    (value: boolean | ((value: boolean) => boolean)) => {
      const openState = typeof value === 'function' ? value(open) : value
      if (setOpenProp) {
        setOpenProp(openState)
      } else {
        _setOpen(openState)
      }

      // Persist sidebar state to cookies
      // (read back during SSR by the app to pass `defaultOpen`, so the first
      // render already has the right state)
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; samesite=lax`
    },
    [setOpenProp, open],
  )

  // Toggle sidebar (mobile or desktop)
  const toggleSidebar = React.useCallback(() => {
    return isMobile ? setOpenMobile((open) => !open) : setOpen((open) => !open)
  }, [isMobile, setOpen, setOpenMobile])

  // Keyboard shortcut to toggle sidebar
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault()
        toggleSidebar()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleSidebar])

  const state = open ? 'expanded' : 'collapsed'

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      state,
      open,
      setOpen,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
    }),
    [state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar],
  )

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        style={
          {
            '--sidebar-width': SIDEBAR_WIDTH,
            '--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
            ...style,
          } as React.CSSProperties
        }
        className={cn(
          [
            // Grouping
            'group/sidebar-wrapper',

            // Layout
            'flex min-h-svh w-full',

            // Inset (#932): the column and the frame around the page are one
            // chrome surface, painted by the app behind them.
          ].join(' '),
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

/**
 * Sidebar
 * Main sidebar container with responsive behavior
 * Supports three collapsible modes: offcanvas, icon, none
 * Renders as Sheet on mobile, fixed positioned sidebar on desktop
 */
function Sidebar({
  side = 'left',
  variant = 'sidebar',
  collapsible = 'offcanvas',
  className,
  children,
  dir,
  ...props
}: SidebarProps) {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar()

  // Non-collapsible sidebar
  if (collapsible === 'none') {
    return (
      <div
        data-slot="sidebar"
        className={cn(
          [
            // Layout
            'flex h-full w-(--sidebar-width) flex-col',

            // Styling
            'bg-sidebar text-sidebar-foreground',
          ].join(' '),
          className,
        )}
        {...props}
      >
        {children}
      </div>
    )
  }

  // Mobile sidebar (Sheet)
  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
        <SheetContent
          dir={dir}
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className={cn(
            [
              // Layout: 85 % of a phone (the sheet's 3/4 cut the longest
              // names at 320px), leaving a strip ≥ 44px to tap it closed.
              'w-(--sidebar-width) data-[side=left]:w-[85%] data-[side=right]:w-[85%]',

              // Styling: glass like the app's header (#505), no edge line,
              // the panels' shadow.
              'bg-glass-chrome text-sidebar-foreground border-0 shadow-glass-lg backdrop-blur-(--glass-blur)',

              // Spacing
              'p-0',

              // Hide close button
              '[&>button]:hidden',
            ].join(' '),
          )}
          style={
            {
              '--sidebar-width': SIDEBAR_WIDTH_MOBILE,
            } as React.CSSProperties
          }
          side={side}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menu</SheetTitle>
            <SheetDescription>Navigation de l’application.</SheetDescription>
          </SheetHeader>
          <div className="flex h-full w-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    )
  }

  // Desktop sidebar
  return (
    <div
      className={cn(
        [
          // Grouping & Peering
          'group peer',

          // Visibility
          'hidden md:block',

          // Styling
          'text-sidebar-foreground',
        ].join(' '),
      )}
      data-state={state}
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-variant={variant}
      data-side={side}
      data-slot="sidebar"
    >
      {/* Sidebar gap spacer */}
      <div
        data-slot="sidebar-gap"
        className={cn(
          [
            // Layout
            'relative',
            'w-(--sidebar-width)',

            // Styling
            'bg-transparent',

            // Transitions
            'transition-[width] duration-200 ease-linear',

            // Collapsible States (Offcanvas)
            'group-data-[collapsible=offcanvas]:w-0',

            // Collapsible States (Icon)
            variant === 'floating'
              ? 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]'
              : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',

            // Side States
            'group-data-[side=right]:rotate-180',
          ].join(' '),
        )}
      />
      <div
        data-slot="sidebar-container"
        data-side={side}
        // Offcanvas, hidden: the column is slid out of view; `inert` also
        // takes its links out of the tab order and of the accessibility tree
        // (not `visibility`, which children with their own transitions would
        // keep animating, so a control could not take the focus at once).
        inert={state === 'collapsed' && collapsible === 'offcanvas'}
        className={cn(
          [
            // Positioning: `inset-y-0` alone sets the height, so the column
            // follows the visible area (no `h-svh`: in iOS Safari landscape
            // the small viewport is far shorter than the screen once the
            // toolbars collapse, and the column stopped above the bottom).
            'fixed inset-y-0 z-10',

            // Visibility
            'hidden md:flex',

            // Layout
            'w-(--sidebar-width)',

            // Transitions
            'transition-[left,right,width] duration-200 ease-linear motion-reduce:transition-none',

            // Side: Left
            'data-[side=left]:left-0',
            'data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]',

            // Side: Right
            'data-[side=right]:right-0',
            'data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',

            // Variant: Floating
            variant === 'floating'
              ? [
                  'p-2',
                  'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]',
                ].join(' ')
              : [
                  'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',
                  // No edge line (#505): a soft shadow on the page's side;
                  // inset, none: the page is the panel (#932).
                  variant === 'sidebar' &&
                    'group-data-[side=left]:shadow-[10px_0_24px_-16px_var(--glass-shadow)] group-data-[side=right]:shadow-[-10px_0_24px_-16px_var(--glass-shadow)]',
                  // Edge-to-edge (viewport-fit=cover): keep the column clear
                  // of the notch in landscape and of the home indicator. The
                  // in-flow gap is already offset by the body's safe-area
                  // padding.
                  'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
                  'data-[side=left]:left-[env(safe-area-inset-left)]',
                  'data-[side=right]:right-[env(safe-area-inset-right)]',
                ].join(' '),
          ].join(' '),
          className,
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className={cn(
            [
              // Layout
              'flex size-full flex-col',

              // Styling: the app chrome's glass (#505), one block with the
              // header. Inset (#932): no fill of its own, the chrome surface
              // behind it shows through, so column and frame never differ.
              'bg-glass-chrome backdrop-blur-(--glass-blur)',
              'group-data-[variant=inset]:bg-transparent group-data-[variant=inset]:backdrop-blur-none',

              // Variant: Floating
              'group-data-[variant=floating]:rounded-lg',
              'group-data-[variant=floating]:shadow-sm',
              'group-data-[variant=floating]:ring-1',
              'group-data-[variant=floating]:ring-sidebar-border',
            ].join(' '),
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

/**
 * Sidebar Trigger
 * Button to toggle sidebar visibility
 * Uses ghost icon-only button with PanelLeft icon
 */
function SidebarTrigger({ className, onClick, ...props }: SidebarTriggerProps) {
  const { toggleSidebar } = useSidebar()

  return (
    <Button
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      ghost
      iconOnly
      size="sm"
      className={cn(className)}
      onClick={(event) => {
        onClick?.(event)
        toggleSidebar()
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">Afficher ou masquer le menu</span>
    </Button>
  )
}

/**
 * Sidebar Rail
 * Invisible rail element for hover-to-expand interaction
 * Appears on the edge of collapsed sidebar for easy re-expansion
 */
function SidebarRail({ className, ...props }: SidebarRailProps) {
  const { toggleSidebar } = useSidebar()

  return (
    <button
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label="Afficher ou masquer le menu"
      tabIndex={-1}
      onClick={toggleSidebar}
      title="Afficher ou masquer le menu"
      className={cn(
        [
          // Positioning
          'absolute inset-y-0 z-20',

          // Layout
          'w-4',

          // Visibility
          'hidden sm:flex',

          // Side Positioning
          'group-data-[side=left]:-right-4',
          'group-data-[side=right]:left-0',

          // Cursor
          'in-data-[side=left]:cursor-w-resize',
          'in-data-[side=right]:cursor-e-resize',
          '[[data-side=left][data-state=collapsed]_&]:cursor-e-resize',
          '[[data-side=right][data-state=collapsed]_&]:cursor-w-resize',

          // Transitions
          'transition-all ease-linear',

          // Text Direction
          'ltr:-translate-x-1/2',
          'rtl:-translate-x-1/2',

          // Visual Indicator (After)
          'after:absolute after:inset-y-0',
          'after:start-1/2',
          'after:w-[2px]',
          'hover:after:bg-sidebar-border',

          // Offcanvas Mode
          'group-data-[collapsible=offcanvas]:translate-x-0',
          'group-data-[collapsible=offcanvas]:after:left-full',
          'hover:group-data-[collapsible=offcanvas]:bg-sidebar',
          '[[data-side=left][data-collapsible=offcanvas]_&]:-right-2',
          '[[data-side=right][data-collapsible=offcanvas]_&]:-left-2',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sidebar Inset
 * Main content area that adjusts based on sidebar state
 * Automatically handles responsive margins for inset variant
 */
function SidebarInset({ className, ...props }: SidebarInsetProps) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        [
          // Positioning
          'relative',

          // Layout
          'flex w-full flex-1 flex-col',

          // Styling
          'bg-background',

          // Inset Variant (Desktop, #932, after the owner's GitLab capture):
          // the page as a panel set into the chrome surface, below it: flush
          // with the window's right and bottom, one rounded corner where the
          // column meets the header, a soft shadow falling into it from
          // their edge, over the page (`chrome-inset-shade`, `globals.css`).
          'md:peer-data-[variant=inset]:rounded-tl-card',
          'md:peer-data-[variant=inset]:overflow-hidden',
          'md:peer-data-[variant=inset]:chrome-inset-shade',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}
/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  SIDEBAR_COOKIE_NAME,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  sidebarMenuButtonVariants,
  useSidebar,
  type SidebarCollapsible,
  type SidebarContentProps,
  type SidebarFooterProps,
  type SidebarGroupActionProps,
  type SidebarGroupContentProps,
  type SidebarGroupLabelProps,
  type SidebarGroupProps,
  type SidebarHeaderProps,
  type SidebarInputProps,
  type SidebarInsetProps,
  type SidebarMenuActionProps,
  type SidebarMenuBadgeProps,
  type SidebarMenuButtonProps,
  type SidebarMenuItemProps,
  type SidebarMenuProps,
  type SidebarMenuSkeletonProps,
  type SidebarMenuSubButtonProps,
  type SidebarMenuSubItemProps,
  type SidebarMenuSubProps,
  type SidebarProps,
  type SidebarProviderProps,
  type SidebarRailProps,
  type SidebarSeparatorProps,
  type SidebarSide,
  type SidebarState,
  type SidebarTriggerProps,
  type SidebarVariant,
}
