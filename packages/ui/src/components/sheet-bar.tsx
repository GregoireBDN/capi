'use client'

import { CheckIcon, ChevronLeftIcon, XIcon } from 'lucide-react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import * as React from 'react'

import { Button } from './button'
import { cn } from '../lib/utils'
import {
  PANEL_CLOSE,
  PANEL_CLOSE_FLAT,
  SheetGrabbedContext,
  useRegisterPanelBar,
} from './panel-close'
import { useScrolledUnder } from './sheet-scrolled'
import {
  isFullScreenPanel,
  SheetStepNav,
  SheetStepRail,
  stepSummary,
} from './sheet-step-nav'
type SheetTitleProps = React.ComponentProps<typeof SheetPrimitive.Title>
type SheetDescriptionProps = React.ComponentProps<
  typeof SheetPrimitive.Description
>
type SheetBarProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  title: React.ReactNode
  description?: React.ReactNode
  /** A step back (‹) in place of closing (✕). */
  onBack?: () => void
  backLabel?: string
  closeLabel?: string
  /** The main action, round, at the end of the bar (`SheetBarAction`). */
  action?: React.ReactNode
  /**
   * A stepped editor's steps (`SheetSteps`), under the title; the
   * description is then read by screen readers only.
   */
  steps?: React.ReactNode
  /**
   * The title, focusable: a stepped editor focuses it on each step, so
   * keyboards and screen readers start from the top (never a field).
   */
  titleRef?: React.Ref<HTMLHeadingElement>
  /**
   * A control shown in the title's place (the add flow's kind switch,
   * #1242); the title is then for screen readers only.
   */
  titleControl?: React.ReactNode
}
type SheetBarActionProps = Omit<
  React.ComponentProps<typeof Button>,
  'children' | 'iconOnly'
> & {
  /** What the action does (« Enregistrer »): its accessible name. */
  label: string
  /** Default: a check mark. */
  icon?: React.ReactNode
}
/**
 * A round button of the bar: an exact 40px circle (the buttons' default
 * minimum height would make it an oval).
 */
const ROUND =
  'size-[40px] min-h-0 shrink-0 aspect-square rounded-full p-0 [&_svg]:size-[18px]'

type BarShape = { back: boolean; stepped: boolean; grabbed: boolean }

/** The bar's row: its padding, by what it holds. */
function barRowClass({ back, stepped, grabbed }: BarShape) {
  return cn(
    'flex min-h-[56px] items-start gap-2 py-2 pr-3',
    back && !stepped ? 'pl-3' : 'pl-4',
    // Room between the title and a stepped editor's steps (#891).
    stepped && 'pb-4',
    // A full-screen panel (#1212, « A · Alignée »): the buttons on the
    // content's edges (22px), with more air above them.
    'group-data-[side=screen]/sheet:pt-[16px] group-data-[side=screen]/sheet:pr-4 group-data-[side=screen]/sheet:pl-4',
    // « B · Aérée » (#1165): the grabber, then 18px of air above the
    // title, the same side margins as the content.
    grabbed && 'pt-[33px] pr-4',
  )
}

/** A ✕ on the right: not beside a step back, never on a bottom sheet. */
function showsClose({ back, stepped, grabbed }: BarShape) {
  return !grabbed && (stepped || !back)
}

/**
 * Sheet Bar
 * The top bar of a full-screen editor (`side="screen"`, #385, the owner's
 * « Ronds »): a round ✕ (or ‹ for a step back), the title in the middle,
 * the main action as a round button (`SheetBarAction`), then the
 * description under it.
 */
function SheetBar({
  title,
  description,
  onBack,
  backLabel = 'Retour',
  closeLabel = 'Fermer',
  action,
  steps,
  titleRef,
  titleControl,
  className,
  ...props
}: SheetBarProps) {
  // A stepped editor: ‹ and the action move to the bottom (#891).
  const stepped = steps !== undefined
  const [bar, setBar] = React.useState<HTMLDivElement | null>(null)
  // Where a stepped editor's ‹ and action go (the owner, 2026-12-12, #1041): a
  // full-screen panel (phone) keeps the bottom pill, hidden while the
  // keyboard is open; a modal puts them around the steps, up here, so
  // nothing floats over its end (« Supprimer »).
  const fullScreen = isFullScreenPanel(bar)
  const inPill = stepped && fullScreen
  // A full-screen panel's bar is flat (#1212): a fine line only once the
  // content has scrolled under it.
  const scrolled = useScrolledUnder(bar, fullScreen)
  // A bottom sheet: its grabber closes it, no ✕ here (#1165).
  const grabbed = React.useContext(SheetGrabbedContext)
  useRegisterPanelBar()
  // `type="button"`: the bar sits inside the editor's form, where a button
  // without a type would submit it (a step back moved forward again).
  const leave = (
    <Button
      type="button"
      variant="secondary"
      iconOnly
      className={cn(PANEL_CLOSE, PANEL_CLOSE_FLAT)}
      aria-label={backLabel}
      onClick={onBack}
    >
      <ChevronLeftIcon aria-hidden />
    </Button>
  )
  const close = (
    <Button
      type="button"
      variant="secondary"
      iconOnly
      className={cn(PANEL_CLOSE, PANEL_CLOSE_FLAT)}
      aria-label={closeLabel}
    >
      <XIcon aria-hidden />
    </Button>
  )
  return (
    <div
      ref={setBar}
      data-slot="sheet-bar"
      data-scrolled={scrolled || undefined}
      className={cn(
        'relative z-10 shrink-0',
        // On a full-screen editor the bar is flat (#1212, the owner's « B ·
        // Fondu + trait »): the panel's own colour, no shadow; a fine line
        // appears only while the content is scrolled under it.
        'group-data-[side=screen]/sheet:bg-popover',
        'transition-shadow duration-150',
        'data-scrolled:shadow-[0_1px_0_color-mix(in_oklab,var(--foreground)_9%,transparent)]',
        // Under the notch, the bar's colour reaches the top of the screen.
        'group-data-[side=screen]/sheet:-mt-[env(safe-area-inset-top)]',
        'group-data-[side=screen]/sheet:pt-[env(safe-area-inset-top)]',
        // Under a bottom sheet's grabber, the bar is where a finger takes it
        // down (#1165): no scrolling or selecting from here.
        grabbed && 'touch-none select-none',
        className,
      )}
      {...props}
    >
      {/* #891 (the owner's choice): the title on the left, in full; the
          main action, then the ✕ on the right. A step back (‹) stays on
          the left, in place of the ✕. A stepped editor keeps only its
          title and ✕ up here: ‹ and its action go to `SheetStepNav` (phones)
          or around the steps (`SheetStepRail`, a modal, #1041). */}
      <div className={barRowClass({ back: !!onBack, stepped, grabbed })}>
        {onBack && !stepped && leave}
        <SheetTitle
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className={cn(
            'outline-none',
            // Sized in px (the app's root is 22px); never cut, never centred.
            'min-w-0 flex-1 text-left text-[17px] leading-[20px] font-semibold break-normal',
            // Two lines at most, never three (the owner, #891): a size
            // smaller on the narrowest phones, cut beyond that.
            'max-[359px]:text-[15px] max-[359px]:leading-[19px]',
            // As tall as the round buttons: one line sits level with their
            // middle, two lines span them exactly (the owner, #891).
            'flex min-h-[40px] items-center',
            // Clear of the buttons.
            'mr-2',
            titleControl !== undefined && 'sr-only',
          )}
        >
          <span className="line-clamp-2 min-w-0">{title}</span>
        </SheetTitle>
        {titleControl !== undefined && (
          <div className="mr-2 flex min-h-[40px] min-w-0 flex-1 items-center">
            {titleControl}
          </div>
        )}
        {!stepped && action}
        {showsClose({ back: !!onBack, stepped, grabbed }) && (
          <SheetPrimitive.Close asChild>{close}</SheetPrimitive.Close>
        )}
      </div>
      {inPill ? (
        // The steps sit in the bottom dock (#1212): here, what the earlier
        // ones chose, in a short line under the title.
        <StepSummary steps={steps} />
      ) : (
        <SheetStepRail
          steps={steps}
          onBack={onBack}
          backLabel={backLabel}
          action={action}
        />
      )}
      {description && (
        <SheetDescription
          className={cn(
            'px-4 pb-3 text-[15px] leading-snug',
            steps !== undefined && 'sr-only',
          )}
        >
          {description}
        </SheetDescription>
      )}
      {inPill && (
        <SheetStepNav
          anchor={bar}
          onBack={onBack}
          backLabel={backLabel}
          action={action}
          steps={steps}
        />
      )}
    </div>
  )
}

/** « − 12,50 € · Restaurants », under the title of a docked editor. */
function StepSummary({ steps }: { steps: React.ReactNode }) {
  const summary = stepSummary(steps)
  if (!summary) return null
  return (
    <p className="text-muted-foreground -mt-3 truncate px-4 pb-2 text-[13px] leading-tight">
      {summary}
    </p>
  )
}

/**
 * Sheet Bar Action
 * The round main action of a `SheetBar` (a check mark by default): filled
 * once it can be used, greyed out before (`disabled`).
 */
function SheetBarAction({
  label,
  icon,
  loading,
  className,
  ...props
}: SheetBarActionProps) {
  return (
    <Button
      // A plain button unless the caller makes it the form's submit.
      type="button"
      iconOnly
      loading={loading}
      aria-label={label}
      title={label}
      className={cn(
        ROUND,
        '[&_svg]:size-[20px]',
        'disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100',
        className,
      )}
      {...props}
    >
      {/* While loading, the spinner alone */}
      {!loading && (icon ?? <CheckIcon aria-hidden strokeWidth={2.6} />)}
    </Button>
  )
}

/**
 * Sheet Title
 * Heading for the sheet content
 * Uses heading font with medium weight
 */
function SheetTitle({ className, ...props }: SheetTitleProps) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        [
          // Typography
          'font-heading text-base font-medium text-foreground',
        ].join(' '),
        className,
      )}
      {...props}
    />
  )
}

/**
 * Sheet Description
 * Explanatory text below the title
 */
function SheetDescription({ className, ...props }: SheetDescriptionProps) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm text-glass-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  SheetBar,
  SheetBarAction,
  SheetDescription,
  SheetTitle,
  type SheetBarActionProps,
  type SheetBarProps,
  type SheetDescriptionProps,
  type SheetTitleProps,
}
