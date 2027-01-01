import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { CircleCheck } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import {
  CAPTURED_PAGE,
  foreignAmount,
  SOURCE_LABELS,
  splitCaptures,
} from '@capi/shared/captures'
import { formatShortDay } from '@capi/shared/period'
import { DeclinedPile, SectionCount } from '#/capture/DeclinedPile'
import { captureInboxQuery } from '#/capture/queries'
import { SOURCE_ICONS } from '#/capture/source-icons'
import { haptic } from '#/lib/haptics'
import { PAGES } from '#/lib/pages'
import { useTheme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { useDeclined } from '#/todos/use-declined'
import { Amount } from '#/ui/Amount'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/**
 * « Paiements notés » (#1017): the payments noted on the phone (Apple Pay, a
 * dictation, a screenshot, Claude), waiting to be filed, oldest first. One
 * card each, those maybe declined asked about first (#1865); a tap opens the payment's panel.
 */
export default function ToConfirm() {
  const theme = useTheme()
  const inbox = useQuery(captureInboxQuery)
  const year = currentDay().slice(0, 4)
  const lines = inbox.data ?? []
  const { doubted, toFile } = splitCaptures(lines)
  const { busy, keep, remove } = useDeclined()
  return (
    <Screen>
      <PageHeader
        title={PAGES['/to-confirm']}
        subtitle={CAPTURED_PAGE.subtitle}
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
          title={CAPTURED_PAGE.empty}
          color={theme.good}
        />
      ) : (
        <View style={{ gap: 24 }}>
          <DeclinedPile
            lines={doubted}
            year={year}
            busy={busy !== null}
            onKeep={keep}
            onDelete={remove}
          />
          {toFile.length > 0 && (
            <View style={{ gap: 11 }}>
              {doubted.length > 0 && (
                <SectionTitle end={<SectionCount value={toFile.length} />}>
                  À classer
                </SectionTitle>
              )}
              <View
                accessibilityLabel="Paiements à classer"
                style={{ gap: 11 }}
              >
                {toFile.map((line) => (
                  <Row
                    key={line.id}
                    card
                    leading={
                      <Disc
                        icon={SOURCE_ICONS[line.source]}
                        color={theme.primary}
                      />
                    }
                    title={line.merchant}
                    wrapSubtitle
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
                      router.push({
                        pathname: '/confirmer',
                        params: { id: line.id },
                      })
                    }}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      )}
    </Screen>
  )
}
