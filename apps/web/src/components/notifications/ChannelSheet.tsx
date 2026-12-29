import { commonChannel, DELIVERY } from '@capi/shared/notification-subjects'
import type { NotificationChannel } from '@capi/shared/notifications'
import { Sheet, SheetBar, SheetContent, useIsMobile } from '@capi/ui'
import type { NotificationKindSettingDto } from '#/api/types.gen'
import { ChannelChoice } from './ChannelChoice'

/**
 * « Recevoir par » (#1645): one way for every notification at once. Each
 * can still go another way, from its own sheet; security keeps its own.
 */
export function ChannelSheet({
  open,
  kinds,
  onChange,
  onClose,
}: {
  open: boolean
  kinds: readonly NotificationKindSettingDto[]
  onChange: (channel: NotificationChannel) => void
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        <SheetBar title={DELIVERY.channel.label} />
        <div className="space-y-3 px-4 pt-2 pb-5">
          <ChannelChoice
            value={commonChannel(kinds)}
            pushLocked={false}
            onChange={onChange}
          />
          <p className="text-muted-foreground px-1 text-xs">
            Pour tous les sujets, sauf la sécurité.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  )
}
