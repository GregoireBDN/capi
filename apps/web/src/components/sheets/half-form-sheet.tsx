import {
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  SheetHiddenBar,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { createContext, useContext, useEffect, useRef } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  EDITOR_STEADY_HEIGHT,
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from './form-sheet'
import type { FormSheetMainKey, FormSheetSecondKey } from './form-sheet'
import { useHeldHeight } from './held-height'
import { CardCornersContext } from './money-card'

/** A list or a calendar shown in place of the form, in the same panel. */
export interface HalfSheetPage {
  title: ReactNode
  /** ‹ back to the form; absent while there is no form to go back to. */
  onBack?: () => void
  /** One steady height, for a list with a search. */
  tall?: boolean
  /** A `CardPage`: its card says it, the title is for screen readers. */
  card?: boolean
  content: ReactNode
}

/** A page with a search keeps one height, whatever it finds. */
const TALL = cn(
  'data-[side=bottom]:h-[min(88dvh,calc(100dvh-var(--keyboard-inset,0px)-2rem))]',
  EDITOR_STEADY_HEIGHT,
)

/** Whether the form is a page of a panel already open (`PanelPage`). */
const PanelPageContext = createContext(false)

/**
 * A `HalfFormSheet` in here takes the place of what the open panel shows,
 * with ‹ to go back to it: never a panel over a panel (the owner, #1279).
 */
export function PanelPage({ children }: { children: ReactNode }) {
  return <PanelPageContext value={true}>{children}</PanelPageContext>
}

/**
 * The half panel itself: as tall as what it holds, a modal on a computer.
 * `isMobile` comes from what stays mounted while the panel is closed:
 * `useIsMobile` says « computer » on its first render.
 */
export function HalfSheetContent({
  isMobile,
  tall = false,
  className,
  children,
}: {
  isMobile: boolean
  /** One steady height, for a list with a search. */
  tall?: boolean
  /** A computer's width, for a panel that shows a picture. */
  className?: string
  children: ReactNode
}) {
  return (
    <SheetContent
      side={isMobile ? 'bottom' : 'center'}
      // On a phone the panel itself takes the focus: no keyboard (#385), no
      // row or key ringed as if it were chosen. A computer goes to the
      // first field, to type at once.
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        const panel = event.currentTarget as HTMLElement | null
        const field = isMobile ? null : panel?.querySelector('input')
        ;(field ?? panel)?.focus()
      }}
      className={cn(
        'gap-0 overflow-hidden outline-none data-[side=bottom]:pb-0',
        tall
          ? TALL
          : 'data-[side=bottom]:max-h-[calc(90svh-var(--keyboard-inset,0px))]',
        className,
      )}
    >
      {children}
    </SheetContent>
  )
}

/**
 * A short form (#1274: one amount or four rows were lost in a full screen):
 * on a phone a bottom sheet as tall as what it holds, over the page; a
 * centred modal elsewhere. « Enregistrer » across the bottom, the `second`
 * keys under it. `onBack` puts a ‹ before the title; `page` takes the form's
 * place (#1265), never a panel over a panel (#1279). In a `PanelPage`, the
 * same form without a panel of its own. With `card`, the form starts with a
 * `MoneyCard` that says what it is about (#1631): no title above it.
 */
export function HalfFormSheet({
  open,
  onClose,
  title,
  description,
  about = false,
  card = false,
  step = 'form',
  onBack,
  action,
  disabled = false,
  loading,
  main,
  second,
  saveLabel,
  unsaved,
  onSubmit,
  page,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** For screen readers: what the panel changes. */
  description: string
  /** Shows the description under the title: what no field says. */
  about?: boolean
  /** The form's `MoneyCard` says it: the title is for screen readers only. */
  card?: boolean
  /** Which form it is, when it has several: one height for all of them. */
  step?: string
  onBack?: () => void
  /** At the right of the title; not on a `page`. */
  action?: ReactNode
  disabled?: boolean
  loading: boolean
  /** The main key, when it is not « Enregistrer ». */
  main?: FormSheetMainKey
  second?: FormSheetSecondKey | readonly FormSheetSecondKey[]
  /** The main key's word when it does more than keep (« Réduire »). */
  saveLabel?: string
  /** Something was set without a field (− / + keys): leaving asks first. */
  unsaved?: boolean
  onSubmit: () => void
  page?: HalfSheetPage
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  const inPanel = useContext(PanelPageContext)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && !loading) onSubmit()
  }
  const back = onBack ?? (inPanel ? onClose : undefined)
  const shown = (
    <>
      <FormBar
        title={title}
        description={description}
        about={about}
        card={card}
        page={page}
        onBack={back}
        action={action}
      />
      {page ? (
        page.content
      ) : (
        <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
          <FormSheetBody className={cn('pt-1 pb-2', card && 'pt-[30px]')}>
            {inPanel && <FocusFirstField />}
            <CardCornersContext value={{ onBack: back, closable: !isMobile }}>
              {children}
            </CardCornersContext>
          </FormSheetBody>
          <FormSheetSave
            disabled={disabled}
            loading={loading}
            main={main}
            second={second}
            label={saveLabel}
          />
        </form>
      )}
    </>
  )
  if (inPanel) return open ? shown : null
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      unsaved={unsaved}
    >
      <HalfSheetContent isMobile={isMobile} tall={page?.tall}>
        <PagedForm page={page} step={step}>
          {shown}
        </PagedForm>
      </HalfSheetContent>
    </Sheet>
  )
}

/** The title of the form, or of the page that takes its place. */
function FormBar({
  title,
  description,
  about,
  card,
  page,
  onBack,
  action,
}: {
  title: ReactNode
  description: string
  about: boolean
  card: boolean
  page?: HalfSheetPage
  onBack?: () => void
  action?: ReactNode
}) {
  if (page ? page.card : card)
    return (
      <SheetHiddenBar
        title={page ? page.title : title}
        description={description}
      />
    )
  const described = about && !page
  return (
    <>
      <SheetBar
        title={page ? page.title : title}
        description={described ? description : undefined}
        onBack={page ? page.onBack : onBack}
        action={page ? undefined : action}
      />
      {!described && (
        <SheetDescription className="sr-only">{description}</SheetDescription>
      )}
    </>
  )
}

/**
 * The form and the page taking its place: one height for both, and what was
 * typed in the form still counts while its page is shown (`typed-fields.ts`).
 */
function PagedForm({
  page,
  step,
  children,
}: {
  page?: HalfSheetPage
  step: string
  children: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  useHeldHeight(frame, page ? (page.tall ? 'tall' : 'page') : step)
  return (
    <div
      ref={frame}
      data-keeps-fields=""
      className="flex min-h-0 flex-1 flex-col"
    >
      {children}
    </div>
  )
}

/** The panel is open already: on a computer, its new page's first field. */
function FocusFirstField() {
  const mark = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const panel = mark.current?.closest<HTMLElement>('[data-side]')
    const field =
      panel?.dataset.side === 'bottom' ? null : panel?.querySelector('input')
    ;(field ?? panel)?.focus()
  }, [])
  return <span ref={mark} hidden />
}
