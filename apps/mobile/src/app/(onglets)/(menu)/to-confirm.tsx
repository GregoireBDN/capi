import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { CircleCheck } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { foreignAmount, SOURCE_LABELS } from '@capi/shared/captures'
import { formatShortDay } from '@capi/shared/period'
import { captureInboxQuery } from '#/capture/queries'
import { SOURCE_ICONS } from '#/capture/source-icons'
import { haptic } from '#/lib/haptics'
import { PAGES } from '#/lib/pages'
import { useTheme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Amount } from '#/ui/Amount'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

/**
 * « À confirmer » (#1017): the payments noted on the phone (Apple Pay, a
 * dictation, a screenshot, Claude), waiting to be filed, oldest first. One
 * card each; a tap opens the payment's panel.
 */
export default function ToConfirm() {
  const theme = useTheme()
  const inbox = useQuery(captureInboxQuery)
  const year = currentDay().slice(0, 4)
  const lines = inbox.data ?? []
  return (
    <Screen>
      <PageHeader
        title={PAGES['/to-confirm']}
        subtitle="Notés sur le téléphone"
        icon={PAGE_ICONS['/to-confirm']}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {inbox.isPending ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : inbox.isError ? (
        <LoadError
          error={inbox.error}
          onRetry={() => void inbox.refetch()}
          busy={inbox.isRefetching}
        />
      ) : lines.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title="Rien à confirmer"
          color={theme.good}
        />
      ) : (
        <View accessibilityLabel="Paiements à confirmer" style={{ gap: 11 }}>
          {lines.map((line) => (
            <Row
              key={line.id}
              card
              leading={
                <Disc icon={SOURCE_ICONS[line.source]} color={theme.primary} />
              }
              title={line.merchant}
              subtitle={`${formatShortDay(line.day, year)} · ${SOURCE_LABELS[line.source]}`}
              amount={
                foreignAmount(line) ? (
                  <T size={18} weight={600} tabular>
                    {foreignAmount(line)}
                  </T>
                ) : (
                  <Amount cents={line.amountCents} />
                )
              }
              onPress={() => {
                haptic.open()
                router.push({ pathname: '/confirmer', params: { id: line.id } })
              }}
            />
          ))}
        </View>
      )}
    </Screen>
  )
}
