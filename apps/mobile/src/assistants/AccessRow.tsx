import { formatAge } from '@capi/shared/access-labels'
import type { AccessItem, AccessScope } from '@capi/shared/accesses'
import { assistantOfHost } from '@capi/shared/assistants'
import { router } from 'expo-router'
import { KeyRound, Smartphone } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { AssistantLogo } from './AssistantLogo'

/** What it may do, in one word (the sentence is in its panel). */
const SCOPE_WORDS: Record<AccessScope, string> = {
  read: 'Lecture',
  write: 'Classe',
  capture: 'Note',
}

/**
 * One access (#1054): its assistant's mark (or a key), its name, its last
 * use on one short line and what it may do in a word; its end and its calls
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
      amount={
        <T size={16.5} color={theme.muted} numberOfLines={1}>
          {SCOPE_WORDS[access.scope]}
        </T>
      }
      onPress={() => {
        haptic.open()
        router.push(`/acces?key=${encodeURIComponent(access.key)}`)
      }}
    />
  )
}
