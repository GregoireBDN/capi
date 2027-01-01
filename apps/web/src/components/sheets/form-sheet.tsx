import { Button, SheetBar, SheetBarAction } from '@capi/ui'
import type { SheetBarActionProps } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, PlusIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

/*
 * Layout of an editor (#385, the owner's « B. Plein écran » with « Ronds »,
 * then the same on a computer): `SheetBar` on top (the title, ‹, ✕ on a computer, the
 * round main action submitting the form, the steps of a stepped editor), the
 * fields in a body that scrolls, no footer; the other actions (« Supprimer »)
 * at the end of the body. On a phone it comes from the bottom, as tall as its
 * content up to almost the whole screen, closed by a swipe down
 * (`side="editor"`, #1308): the keyboard covers the end of the body and never
 * moves a tall one. On a wider screen, a modal in the middle of the page
 * (`side="center"`, #394): never a panel beside it.
 */

/** `side` of an editor's `SheetContent`: from the bottom, else centred. */
export function editorSide(isMobile: boolean) {
  return isMobile ? 'editor' : 'center'
}

/** The top of an editor: the bar (✕ or ‹, the title, the round action). */
export function EditorHeader({
  title,
  description,
  onBack,
  action,
}: {
  title: ReactNode
  description?: ReactNode
  /** ‹ in place of ✕: a step back. */
  onBack?: () => void
  /** The main action, the bar's round button. */
  action?: SheetBarActionProps
  /** Former desktop header's class, ignored. */
  className?: string
}) {
  return (
    <SheetBar
      title={title}
      description={description}
      onBack={onBack}
      action={action && <SheetBarAction {...action} />}
    />
  )
}

/**
 * An editor whose screens differ in height (steps, a list to search) keeps
 * one height as a centred modal, so it never jumps as they change or the
 * list is filtered; on a phone too, as tall as a panel goes.
 */
export const EDITOR_STEADY_HEIGHT =
  'data-[side=editor]:h-(--panel-most) data-[side=center]:h-[min(40rem,calc(100svh-2rem))]'

/** `SheetContent` of a form editor on a phone. */
export const FORM_SHEET_SCREEN = 'gap-0'

/** `SheetContent` of a form editor on a wider screen (a centred modal). */
export const FORM_SHEET_SIDE = 'gap-0'

/** The `<form>` filling the sheet under its header. */
export const FORM_SHEET_FORM = 'flex min-h-0 flex-1 flex-col'

/**
 * The fields: the only part that scrolls (`data-sheet-scroll`: on a phone,
 * room is kept at its end while the keyboard is open).
 */
export function FormSheetBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="form-sheet-body"
      data-sheet-scroll=""
      className={cn(
        'min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-4 pb-4',
        className,
      )}
      {...props}
    />
  )
}

/**
 * The actions other than the main one (« Supprimer », « Retirer »), at the
 * end of the body, one per line.
 */
export function FormSheetMoreActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="form-sheet-more-actions"
      className={cn('flex flex-col gap-2 pt-2 [&>*]:min-h-11', className)}
      {...props}
    />
  )
}

/**
 * What scrolls under the header of an editor whose content is not a
 * `FormSheetBody` (a form with its own padding, a list): the header stays,
 * and on a phone its end makes room for the keyboard.
 */
export function SheetScroll({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-scroll"
      data-sheet-scroll=""
      className={cn(
        'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pt-4',
        className,
      )}
      {...props}
    />
  )
}

/** The one big key of a panel's bottom. */
export const FORM_SHEET_KEY =
  'h-[52px] w-full rounded-full text-[17px] font-semibold [&_svg]:size-[20px]'

/** A key under it: « Supprimer » alone, or beside « Archiver ». */
export const FORM_SHEET_SECOND_KEY =
  'h-[48px] min-w-max flex-1 rounded-full text-[17px] font-semibold whitespace-nowrap [&_svg]:size-[20px]'

/** A `secondary` key inside a panel's body (« Tout »): white there, in blue. */
export const FORM_SHEET_WHITE_KEY =
  'text-primary h-[52px] w-full rounded-full text-[17px] font-semibold [&_svg]:size-[20px]'

/** A panel's bottom, under what scrolls, above the keyboard while typing. */
export function FormSheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-1 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] group-data-keyboard-open/sheet:pb-2">
      {children}
    </div>
  )
}

/** The key under « Enregistrer »: always an icon and a word. */
export interface FormSheetSecondKey {
  icon: LucideIcon
  label: string
  /** For screen readers, when the word alone is not enough. */
  name?: string
  variant: 'danger' | 'success' | 'secondary'
  disabled?: boolean
  onClick: () => void
}

/** The main key when it is not « Enregistrer » (« Résilier », #1268). */
export interface FormSheetMainKey {
  icon: LucideIcon
  label: string
  variant?: 'danger'
}

/**
 * The bottom of an edit (#1246, #1253, #1254), under what scrolls: ✓
 * « Enregistrer » across (+ « Ajouter » when `adding`), then the `second`
 * key under it (« Supprimer »), or two that share the line while their words
 * fit (« Archiver », « Supprimer », #1286), put away while the keyboard is
 * open. Each is a full key: red to delete, white beside it, never a coloured
 * word (#1265, #1705).
 */
export function FormSheetSave({
  adding = false,
  main,
  disabled,
  loading,
  second,
  label,
  form,
  onSave,
}: {
  adding?: boolean
  main?: FormSheetMainKey
  disabled?: boolean
  loading?: boolean
  second?: FormSheetSecondKey | readonly FormSheetSecondKey[]
  /** In place of « Enregistrer », when the key does more than keep. */
  label?: string
  /** The form it submits when it stands outside it. */
  form?: string
  /** Saves on a tap, in a panel without a form. */
  onSave?: () => void
}) {
  const MainIcon = main?.icon ?? (adding ? PlusIcon : CheckIcon)
  const mainLabel = adding ? 'Ajouter' : 'Enregistrer'
  const seconds = second ? [second].flat() : []
  return (
    <FormSheetFooter>
      <Button
        type={onSave ? 'button' : 'submit'}
        form={form}
        onClick={onSave}
        variant={main?.variant}
        disabled={disabled}
        loading={loading}
        className={FORM_SHEET_KEY}
      >
        {!loading && <MainIcon aria-hidden strokeWidth={2.6} />}
        {main?.label ?? label ?? mainLabel}
      </Button>
      {seconds.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1 group-data-keyboard-open/sheet:hidden">
          {seconds.map(({ icon: SecondIcon, ...key }) => (
            <Button
              key={key.label}
              type="button"
              variant={key.variant}
              aria-label={key.name}
              disabled={key.disabled || loading}
              onClick={key.onClick}
              className={cn(
                FORM_SHEET_SECOND_KEY,
                key.variant === 'secondary' && 'text-primary',
              )}
            >
              <SecondIcon aria-hidden />
              {key.label}
            </Button>
          ))}
        </div>
      )}
    </FormSheetFooter>
  )
}
