import { commonChannel, DELIVERY } from '@capi/shared/notification-subjects'
import { useQuery } from '@tanstack/react-query'
import { PanelPage } from '#/budget/PanelPage'
import { useTheme } from '#/lib/theme'
import { ChannelChoice } from '#/notifications/ChannelChoice'
import { notificationSettingsQuery, setChannel } from '#/notifications/queries'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * Réglages › Notifications › « Recevoir par » (#1645), a half panel: one way
 * for every notification at once. Each can still go another way, from its
 * own panel; security keeps its own.
 */
export default function ChannelPanel() {
  const theme = useTheme()
  const data = useQuery(notificationSettingsQuery).data
  if (!data) return <Sheet>{null}</Sheet>
  return (
    <Sheet>
      <PanelPage title={DELIVERY.channel.label} foot={40}>
        <ChannelChoice
          value={commonChannel(data.kinds)}
          onChange={(channel) => void setChannel({ channel })}
        />
        <T size={16} color={theme.muted}>
          Pour tous les sujets, sauf la sécurité.
        </T>
      </PanelPage>
    </Sheet>
  )
}
