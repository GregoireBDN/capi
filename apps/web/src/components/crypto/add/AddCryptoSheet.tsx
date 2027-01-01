import { Sheet, SheetDescription, useIsMobile } from '@capi/ui'
import { HalfSheetContent } from '#/components/sheets'
import { AddCrypto } from './AddCrypto'
import { InPanel } from './frame'

/**
 * « Ajouter des cryptos » of the Crypto page (#1954): a half panel on a
 * phone, a centred dialog on a computer, one height for all its screens.
 */
export function AddCryptoSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange} unsaved={false}>
      <HalfSheetContent isMobile={isMobile} tall>
        <SheetDescription className="sr-only">
          Ajouter des cryptos : où elles sont, puis un relevé, une adresse ou
          leurs quantités
        </SheetDescription>
        <InPanel>
          <AddCrypto onDone={() => onOpenChange(false)} />
        </InPanel>
      </HalfSheetContent>
    </Sheet>
  )
}
