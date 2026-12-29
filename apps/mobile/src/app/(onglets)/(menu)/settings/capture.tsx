import { SETTING_ICONS } from '#/settings/setting-pages'
import {
  CAPTURE_GUIDES,
  CAPTURE_WORDS,
  hasCaptureKey,
  shortcutSubtitle,
} from '@capi/shared/capture-setup'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { CreditCard, Zap, ZapOff } from 'lucide-react-native'
import { View } from 'react-native'
import { accessKeysQuery } from '#/assistants/queries'
import { captureCardsQuery } from '#/capture/queries'
import { SETUP_ICONS } from '#/capture/setup-icons'
import { haptic } from '#/lib/haptics'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { SettingsSection } from '#/settings/SettingsRows'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const open = (to: Href) => {
  haptic.open()
  router.push(to)
}

/** The key's state in big: what the shortcut needs to reach Capi. */
function KeyState({ active }: { active: boolean }) {
  const theme = useTheme()
  return (
    <View accessible style={{ alignItems: 'center', gap: 10, paddingTop: 4 }}>
      <Disc
        icon={active ? Zap : ZapOff}
        color={active ? theme.good : theme.muted}
        size={80}
      />
      <T size={18} weight={600}>
        {active ? CAPTURE_WORDS.keyActive : CAPTURE_WORDS.noKey}
      </T>
    </View>
  )
}

/**
 * Réglages › Saisie automatique (#1018, the owner's « B · Trois cartes »;
 * in the app since #1503): whether a capture key is active, in big; one
 * card per thing to install (the « Capi » shortcut with its key, the Apple
 * Pay automation, Siri and the Action button, the share sheet's « Capi ·
 * capture », #1020), each opening its half panel; then the cards the
 * shortcut has named and the account each pays from.
 */
export default function AutoCapturePage() {
  const theme = useTheme()
  const keys = useQuery(accessKeysQuery)
  const cards = useQuery(captureCardsQuery)
  const accounts = useQuery(accountsQuery).data ?? []
  const hasKey = hasCaptureKey(keys.data ?? [])
  return (
    <Screen onPull={() => Promise.all([keys.refetch(), cards.refetch()])}>
      <PageHeader
        title={CAPTURE_WORDS.title}
        icon={SETTING_ICONS.capture}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {keys.data ? (
        <KeyState active={hasKey} />
      ) : (
        keys.isError && (
          <LoadError
            error={keys.error}
            busy={keys.isFetching}
            onRetry={() => void keys.refetch()}
          />
        )
      )}
      <SettingsSection title={CAPTURE_WORDS.install}>
        <Row
          card
          leading={<Disc icon={SETUP_ICONS.key} color={theme.primary} />}
          title={CAPTURE_WORDS.shortcut}
          subtitle={shortcutSubtitle(hasKey)}
          onPress={() => open('/nouvelle-cle?pour=phone')}
        />
        {CAPTURE_GUIDES.map((guide) => (
          <Row
            key={guide.key}
            card
            leading={
              <Disc icon={SETUP_ICONS[guide.icon]} color={theme[guide.tone]} />
            }
            title={guide.title}
            subtitle={guide.subtitle}
            onPress={() => open(`/raccourci?pour=${guide.key}`)}
          />
        ))}
      </SettingsSection>
      {(cards.data ?? []).length > 0 && (
        <SettingsSection title={CAPTURE_WORDS.cards}>
          {(cards.data ?? []).map((card) => (
            <Row
              key={card.id}
              card
              leading={<Disc icon={CreditCard} color={theme.chart2} />}
              title={card.name}
              subtitle={
                accounts.find((account) => account.id === card.accountId)?.name
              }
              onPress={() => open(`/carte?id=${card.id}`)}
            />
          ))}
        </SettingsSection>
      )}
      <T size={16} color={theme.muted} style={{ paddingHorizontal: 4 }}>
        {CAPTURE_WORDS.reach}
      </T>
    </Screen>
  )
}
