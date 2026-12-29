'use client'

import { ChevronLeftIcon, XIcon } from 'lucide-react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import * as React from 'react'

import { Button } from './button'
import { cn } from '../lib/utils'
import { PANEL_CLOSE, SheetGrabbedContext } from './panel-close'

/**
 * ‹ of a panel (#1707, the owner's « En haut à gauche »): one white disc, at
 * the same place in the top left corner of every page that has one before
 * it. A panel opened directly has none: it slides down, or ✕ on a computer.
 */
export function PanelBackKey({
  label = 'Retour',
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'children' | 'iconOnly'> & {
  label?: string
}) {
  return (
    <Button
      // The bar sits inside the editor's form, where a button without a type
      // would submit it (a step back moved forward again).
      type="button"
      variant="secondary"
      iconOnly
      aria-label={label}
      className={cn(PANEL_CLOSE, className)}
      {...props}
    >
      <ChevronLeftIcon aria-hidden />
    </Button>
  )
}

/** ✕ in the top right corner, on a computer only: a phone has its grabber. */
export function PanelCloseKey({
  label = 'Fermer',
  className,
}: {
  label?: string
  className?: string
}) {
  const grabbed = React.useContext(SheetGrabbedContext)
  if (grabbed) return null
  return (
    <SheetPrimitive.Close asChild>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        aria-label={label}
        className={cn(PANEL_CLOSE, className)}
      >
        <XIcon aria-hidden />
      </Button>
    </SheetPrimitive.Close>
  )
}

/**
 * The same two keys without a `SheetBar`: a money card's badge takes the
 * title's place (#1631), and the panel's first row holds ‹, the badge and ✕.
 * In a box as wide as the content, its top at the bar's height
 * (`PANEL_FIRST_ROW`).
 */
export function PanelCorners({
  onBack,
  backLabel,
}: {
  onBack?: () => void
  backLabel?: string
}) {
  return (
    <>
      {onBack && (
        <PanelBackKey
          label={backLabel}
          onClick={onBack}
          className="absolute top-0 left-0 z-10"
        />
      )}
      <PanelCloseKey className="absolute top-0 right-0 z-10" />
    </>
  )
}
