import { formatAge } from '@capi/shared/access-labels'
import type { AccessItem, AccessScope } from '@capi/shared/accesses'
import { assistantOfHost } from '@capi/shared/assistants'
import { router } from 'expo-router'
import { Eye, KeyRound, Pencil, Receipt, Smartphone } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { AssistantLogo } from './AssistantLogo'

/** What it may do, as an icon and one word (the sentence is in its panel). */
const SCOPE_PILLS: Record<AccessScope, { icon: LucideIcon; word: string }> = {
  read: { icon: Eye, word: 'Lecture' },
  write: { icon: Pencil, word: 'Classe' },
  capture: { icon: Receipt, word: 'Note' },
}

function ScopePill({ scope }: { scope: AccessScope }) {
  const theme = useTheme()
  const { icon: Icon, word } = SCOPE_PILLS[scope]
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: theme.track,
      }}
    >
      <Icon size={14} color={theme.foreground} strokeWidth={2} />
      <T size={14} weight={500} numberOfLines={1}>
        {word}
      </T>
    </View>
  )
}

/**
 * One access (#1054): its assistant's mark (or a key), its name, its last
 * use on one short line and what it may do as a pill; its end and its calls
 * are in the half panel it opens.
 */
export function AccessRow({ access, now }: { access: AccessItem; now: Date }) {
  const theme = useTheme()
  const assistant = access.host ? assistantOfHost(access.host) : undefined
  const use = access.expired
    ? 'Expiré'
    : access.lastUsedAt
      ? `Utilisé ${formatAge(access.lastUsedAt, now)}`
      : 'Jamais utilisé'
  return (
    <Row
      leading={
        assistant ? (
          <AssistantLogo id={assistant} size={36} />
        ) : (
          <Disc
            icon={access.kind === 'app' ? Smartphone : KeyRound}
            color={access.expired ? theme.muted : theme.primary}
          />
        )
      }
      title={access.name}
      subtitle={use}
      trailing={<ScopePill scope={access.scope} />}
      onPress={() => {
        haptic.open()
        router.push(`/acces?key=${encodeURIComponent(access.key)}`)
      }}
    />
  )
}
