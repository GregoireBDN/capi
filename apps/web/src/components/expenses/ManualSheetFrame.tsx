import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import type { ReactNode, RefObject } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { ReceiptViewer } from '#/components/documents'
import { formatCalendarDate, formatCents } from '#/lib/money'

/** A yes/no dialog of the editor: shown while `open`. */
type ConfirmProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

/**
 * The frame of `ManualTransactionSheet`: a page of its own on phones
 * (#385), a dialog elsewhere, with its dialogs (« Abandonner les
 * modifications ? », « Supprimer cette opération ? ») and the receipt
 * viewer (#889).
 */
export function ManualSheetFrame({
  open,
  onOpenChange,
  onKeyDown,
  lastTap,
  focusStep,
  discard,
  removal,
  viewingReceipt,
  onCloseReceipt,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onKeyDown: (event: React.KeyboardEvent) => void
  /** The last tap in the sheet: a blur it caused is not a keyboard's ✓. */
  lastTap: RefObject<{ target: Element; at: number } | null>
  focusStep: () => void
  /** An edit: asks before dropping its changes (#435). */
  discard: ConfirmProps | null
  /** One entered by hand: can be deleted. */
  removal: (ConfirmProps & { item: TransactionDto; loading: boolean }) | null
  viewingReceipt: string | null
  onCloseReceipt: () => void
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  return (
    <>
      {isMobile ? (
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent
            side="screen"
            onKeyDown={onKeyDown}
            onPointerDownCapture={(event) => {
              if (event.target instanceof Element)
                lastTap.current = {
                  target: event.target,
                  at: performance.now(),
                }
            }}
            onOpenAutoFocus={(event) => {
              // The step's heading, or the amount when it opens there (an
              // envelope's « + »): the keyboard comes up at once.
              event.preventDefault()
              focusStep()
            }}
          >
            {children}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent
            className="flex h-[min(34rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
            onKeyDown={onKeyDown}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              focusStep()
            }}
          >
            {children}
          </DialogContent>
        </Dialog>
      )}
      {discard && (
        <ConfirmDialog
          open={discard.open}
          onOpenChange={discard.onOpenChange}
          title="Abandonner les modifications ?"
          description="Ce que vous avez changé n’est pas enregistré : l’opération reste comme avant."
          confirmLabel="Abandonner"
          cancelLabel="Continuer"
          variant="danger"
          onConfirm={discard.onConfirm}
        />
      )}
      {removal && (
        <ConfirmDialog
          open={removal.open}
          onOpenChange={removal.onOpenChange}
          title="Supprimer cette opération ?"
          description={`${formatCents(removal.item.amountCents)} saisis à la main le ${formatCalendarDate(removal.item.bookingDate)}. Vous pourrez annuler juste après.`}
          confirmLabel="Supprimer"
          variant="danger"
          loading={removal.loading}
          onConfirm={removal.onConfirm}
        />
      )}
      <ReceiptViewer
        id={viewingReceipt}
        onOpenChange={(next) => {
          if (!next) onCloseReceipt()
        }}
      />
    </>
  )
}
