import { SETTING_ICONS } from '#/settings/setting-pages'
import {
  CAPTURE_GUIDES,
  CAPTURE_WORDS,
  waysCount,
  wayWorks,
} from '@capi/shared/capture-setup'
import type { SetupGuide } from '@capi/shared/capture-setup'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { Check, CreditCard } from 'lucide-react-native'
import { View } from 'react-native'
import { captureCardsQuery, captureWaysQuery } from '#/capture/queries'
import { SETUP_ICONS } from '#/capture/setup-icons'
import { haptic } from '#/lib/haptics'
import { accountsQuery } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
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

const TICK = 28

/** « 1 sur 3 » in big, on the page, and its bar of one part per way. */
function WaysFigure({ used }: { used: readonly string[] }) {
  const theme = useTheme()
  const { done, of } = waysCount(used)
  return (
    <View
      accessible
      accessibilityLabel={`${done} sur ${of} ${done > 1 ? 'activées' : 'activée'}`}
      style={{ alignItems: 'center', gap: 12, paddingTop: 4 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
        <T size={56} weight="figure" tabular maxFontSizeMultiplier={1}>
          {String(done)}
        </T>
        <T
          size={30}
          weight="figure"
          color={theme.muted}
          maxFontSizeMultiplier={1}
        >
          {`sur ${of}`}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, width: 208 }}>
        {CAPTURE_GUIDES.map((way) => (
          <View
            key={way.key}
            style={{
              flex: 1,
              height: 8,
              borderRadius: 4,
              backgroundColor: wayWorks(way, used)
                ? theme.primary
                : pale(theme.primary, theme.background, theme),
            }}
          />
        ))}
      </View>
    </View>
  )
}

/** A round at the end of a way's card, ticked once the way works. */
function Tick({ works }: { works: boolean }) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={works ? CAPTURE_WORDS.works : CAPTURE_WORDS.toDo}
      style={{
        width: TICK,
        height: TICK,
        borderRadius: TICK / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: works ? theme.primary : undefined,
        borderWidth: works ? 0 : 2.5,
        borderColor: theme.track,
      }}
    >
      {works && <Check size={16} strokeWidth={3} color={theme.onPrimary} />}
    </View>
  )
}

function WayRow({ way, works }: { way: SetupGuide; works: boolean }) {
  const theme = useTheme()
  return (
    <Row
      card
      picks
      leading={
        <Disc icon={SETUP_ICONS[way.icon]} color={theme[way.tone]} size={46} />
      }
      title={way.title}
      trailing={<Tick works={works} />}
      onPress={() => open(`/raccourci?pour=${way.key}`)}
    />
  )
}

/**
 * Réglages › Saisie automatique (#1018, in the app since #1503, redone in
 * #1781 on the owner's « Le compteur »): how many of the three ways to
 * note a payment without typing already work, in big, with its bar; one
 * card per way, ticked once Capi received a payment by it, opening its
 * steps in a half panel; then the cards the shortcut has named and the
 * account each pays from.
 */
export default function AutoCapturePage() {
  const theme = useTheme()
  const ways = useQuery(captureWaysQuery)
  const cards = useQuery(captureCardsQuery)
  const accounts = useQuery(accountsQuery).data ?? []
  const used = ways.data ?? []
  return (
    <Screen onPull={() => Promise.all([ways.refetch(), cards.refetch()])}>
      <PageHeader
        title={CAPTURE_WORDS.title}
        icon={SETTING_ICONS.capture}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {ways.data ? (
        <WaysFigure used={used} />
      ) : (
        ways.isError && (
          <LoadError
            error={ways.error}
            busy={ways.isFetching}
            onRetry={() => void ways.refetch()}
          />
        )
      )}
      <View style={{ gap: 10 }}>
        {CAPTURE_GUIDES.map((way) => (
          <WayRow key={way.key} way={way} works={wayWorks(way, used)} />
        ))}
      </View>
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
    </Screen>
  )
}
