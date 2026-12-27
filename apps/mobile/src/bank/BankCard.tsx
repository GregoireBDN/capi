import { consentLeft, feedsOf, readUntil } from '@capi/shared/bank-connection'
import { formatShortDay } from '@capi/shared/period'
import {
  Check,
  ChevronRight,
  Clock,
  Link,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { BankConnectionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { BankTile } from './BankTile'
import { goToBank, openBank } from './consent'
import { renewConsent } from './queries'
import { updateBank } from './update'

/**
 * A connected bank (#1314, the owner's « Carte banque en haut »): its name,
 * the last day read, and one key for all its accounts. Its consent only
 * shows in its last week. Its top opens its panel.
 */
export function BankCard({
  connection,
  today,
}: {
  connection: BankConnectionDto
  today: string
}) {
  const theme = useTheme()
  const left = consentLeft(connection, today)
  const read = lastRead(connection, today)
  const open = () => {
    haptic.open()
    openBank(connection.id)
  }
  return (
    <Card style={{ padding: 16, gap: 14 }}>
      <Press
        sink={0.98}
        accessibilityLabel={[
          `Réglages de ${connection.bankName}`,
          read?.said,
          left?.soon && renewWords(left.until, today),
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={open}
        style={{ gap: 12 }}
      >
        <View
          style={{
            minHeight: 44,
            gap: 13,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <BankTile name={connection.bankName} />
          <View style={{ flex: 1, gap: 1 }}>
            <T weight={600} numberOfLines={1}>
              {connection.bankName}
            </T>
            {read && (
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <read.icon
                  size={15}
                  color={read.late ? theme.amber : theme.good}
                />
                <T
                  size={16.5}
                  color={read.late ? theme.amber : theme.muted}
                  numberOfLines={1}
                >
                  {read.words}
                </T>
              </View>
            )}
          </View>
          <ChevronRight size={20} color={theme.muted} />
        </View>
        {left?.soon && <RenewSoon until={left.until} today={today} />}
      </Press>
      <BankKey connection={connection} over={left === null} onOpen={open} />
    </Card>
  )
}

/** « ✓ 22 déc. », or that the bank waits for the user's agreement. */
function lastRead(connection: BankConnectionDto, today: string) {
  if (connection.state === 'ended') {
    const words = 'Accord terminé'
    return { icon: TriangleAlert, words, said: words, late: true }
  }
  const until = readUntil(connection)
  if (!until) return null
  const words = formatShortDay(until, today.slice(0, 4))
  return { icon: Check, words, said: `à jour jusqu’au ${words}`, late: false }
}

const renewWords = (until: string, today: string) =>
  `À renouveler avant le ${formatShortDay(until, today.slice(0, 4))}`

/**
 * A consent in its last week: what to do, and before when. The owner found
 * days counted down on the card unreadable, ring or figure (2026-12-23).
 */
export function RenewSoon({ until, today }: { until: string; today: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 44,
        gap: 9,
        borderRadius: 14,
        paddingVertical: 8,
        paddingHorizontal: 13,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: mix(theme.amber, theme.card, 0.14),
      }}
    >
      <Clock size={17} color={theme.amber} />
      <T size={17} weight={600} color={theme.amber} style={{ flex: 1 }}>
        {renewWords(until, today)}
      </T>
    </View>
  )
}

/** The one thing to do: update, renew, or say which account it feeds. */
function BankKey({
  connection,
  over,
  onOpen,
}: {
  connection: BankConnectionDto
  over: boolean
  onOpen: () => void
}) {
  const [busy, setBusy] = useState(false)
  const run = (work: () => Promise<void>) => {
    haptic.key()
    setBusy(true)
    void work().finally(() => setBusy(false))
  }
  if (over)
    return (
      <Button
        icon={RefreshCw}
        label="Renouveler"
        busy={busy}
        onPress={() =>
          run(() => goToBank(() => renewConsent(connection.id), false))
        }
      />
    )
  if (feedsOf(connection).length === 0)
    return <Button icon={Link} label="Choisir le compte" onPress={onOpen} />
  return (
    <Button
      icon={RefreshCw}
      label="Mettre à jour"
      busy={busy}
      onPress={() => run(() => updateBank(connection))}
    />
  )
}
