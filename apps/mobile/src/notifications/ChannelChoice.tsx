import { CHANNEL_WORDS } from '@capi/shared/notifications'
import type { NotificationChannel } from '@capi/shared/notifications'
import { Mail, MailPlus, Smartphone } from 'lucide-react-native'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'

const ICONS = { push: Smartphone, email: Mail, both: MailPlus } as const

/** Phone, email or both; none is ticked while `value` is `null`. */
export function ChannelChoice({
  value,
  pushLocked = false,
  onChange,
}: {
  value: NotificationChannel | null
  pushLocked?: boolean
  onChange: (channel: NotificationChannel) => void
}) {
  return (
    <Card style={{ padding: 6 }}>
      <ChoiceRows<NotificationChannel>
        options={(['push', 'email', 'both'] as const).map((channel) => ({
          value: channel,
          label: CHANNEL_WORDS[channel],
          icon: ICONS[channel],
          disabled: channel === 'push' && pushLocked,
        }))}
        value={value}
        onChange={onChange}
      />
    </Card>
  )
}
