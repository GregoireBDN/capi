'use client'

import { CheckIcon, Loader2Icon } from 'lucide-react'
import * as React from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type ToasterComponentProps = ToasterProps

/* ============================================================================
 * STYLE
 * The owner's « A · Bulle en haut » (#1628): one small white bubble at the top
 * of the screen, as wide as its words, the same on a phone, on a computer and
 * in the Expo app (`apps/mobile/src/ui/Toast.tsx`). A solid disc says what
 * happened (✓ done, ! failed), then a few words, then the action in blue. No
 * toast is filled with its colour, and none has an edge.
 * ========================================================================= */

/** Each type's disc: its shape tells it apart, not its colour alone. */
const TONE = {
  success: '[&_[data-icon]]:bg-done [&_[data-icon]]:text-done-foreground',
  error:
    '[&_[data-icon]]:bg-destructive [&_[data-icon]]:text-destructive-foreground',
  warning: '[&_[data-icon]]:bg-warning [&_[data-icon]]:text-warning-foreground',
  info: '[&_[data-icon]]:bg-primary [&_[data-icon]]:text-primary-foreground',
  loading: '[&_[data-icon]]:bg-muted [&_[data-icon]]:text-muted-foreground',
}

const ACTION = cn(
  '!m-0 !h-[44px] !shrink-0 !rounded-full !pr-2.5 !pl-1.5 !text-[0.75rem] max-[359px]:!text-[0.6675rem]',
  '!bg-transparent !font-semibold focus-visible:!ring-3 focus-visible:!ring-ring/50',
)

const CLASS_NAMES: NonNullable<ToasterProps['toastOptions']>['classNames'] = {
  // Sonner's own sizes are 13px; these are the app's (22px root). Centred by
  // its margins: the bubble takes the width of its words, up to the screen's.
  toast: cn(
    'font-sans !inset-x-0 !mx-auto !w-fit !max-w-full',
    // Under 600px Sonner's list is as wide as the screen, moved by `EDGE`.
    'max-[600px]:!right-[24px] max-[600px]:!max-w-[calc(100%-24px)]',
    'min-h-[50px] !items-center !gap-2.5 !rounded-[25px] !py-[3px] !pr-5 !pl-[11px]',
    'has-[[data-button]]:!pr-2 not-has-[[data-icon]]:!pl-5',
    '!border-0 !bg-(--glass-panel) !text-popover-foreground',
    '!shadow-[var(--glass-shadow-lg)]',
    '!backdrop-blur-(--glass-blur)',
  ),
  content: '!min-w-0 !gap-0 py-1.5',
  // One line each, never a sentence that wraps: the app cuts a long text in
  // its two lines before (`toastLines` of `@capi/shared`).
  title: cn(
    '!text-[0.75rem] !font-semibold !leading-snug max-[359px]:!text-[0.6675rem]',
    'overflow-hidden text-ellipsis whitespace-nowrap',
  ),
  description: cn(
    '!text-[0.68rem] !leading-snug !text-glass-muted-foreground max-[359px]:!text-[0.605rem]',
    'overflow-hidden text-ellipsis whitespace-pre',
  ),
  icon: '!m-0 !size-[28px] !justify-center !rounded-full',
  actionButton: cn(ACTION, '!text-primary hover:!bg-glass-fill'),
  cancelButton: cn(ACTION, '!text-glass-muted-foreground'),
  ...TONE,
}

/** Under the notch, over the header; the sides matter to long words only. */
const EDGE = {
  top: 'calc(10px + env(safe-area-inset-top))',
  right: 'calc(12px + env(safe-area-inset-right))',
  left: 'calc(12px + env(safe-area-inset-left))',
}

/** « ! », or « i » once turned over: the disc is its circle. */
function MarkIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M12 5.5v8M12 18.5v.01" />
    </svg>
  )
}

/* ============================================================================
 * HOOKS
 * ========================================================================= */

/** Sonner's theme follows the `.dark` class of the root. */
function useRootTheme() {
  const [theme, setTheme] = React.useState<'light' | 'dark' | 'system'>(
    'system',
  )

  React.useEffect(() => {
    const updateTheme = () => {
      setTheme(
        document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      )
    }
    updateTheme()
    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [])

  return theme
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

function Toaster({ style, ...props }: ToasterComponentProps) {
  const theme = useRootTheme()

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      position="top-center"
      // One at a time: the newest takes the place of the one before.
      visibleToasts={1}
      icons={{
        success: <CheckIcon className="size-4" strokeWidth={3} />,
        info: <MarkIcon className="size-4 rotate-180" />,
        warning: <MarkIcon className="size-4" />,
        error: <MarkIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--width': '26rem',
          // A modal sheet or dialog sets `pointer-events: none` on the body:
          // toasts stay clickable over it (« Annuler » of an edit made in it).
          pointerEvents: 'auto',
          ...style,
        } as React.CSSProperties
      }
      offset={EDGE}
      mobileOffset={EDGE}
      toastOptions={{ classNames: CLASS_NAMES }}
      {...props}
    />
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { Toaster, type ToasterComponentProps }
