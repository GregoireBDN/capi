import { consentLeft, feedsOf } from '@capi/shared/bank-connection'
import { formatShortDay } from '@capi/shared/period'
import { Clock, Landmark, Link, RefreshCw } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, useWindowDimensions, View } from 'react-native'
import type { BankConnectionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { BankDisc } from '#/ui/BankDisc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { goToBank, openBank } from './consent'
import { renewConsent } from './queries'
import { updateBank } from './update'

/**
 * A connected bank on the pale blue card of Relevés (#1314, #1650): its logo
 * and its name, which open its panel, and one white key for all its
 * accounts. Its consent only shows in its last week, or once it is over.
 */
export function BankRow({
  connection,
  today,
}: {
  connection: BankConnectionDto
  today: string
}) {
  const theme = useTheme()
  const left = consentLeft(connection, today)
  const over = connection.state === 'ended'
  const open = () => {
    haptic.open()
    openBank(connection.id)
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Press
          sink={0.98}
          accessibilityLabel={[
            `Réglages de ${connection.bankName}`,
            over && OVER,
            left?.soon && renewWords(left.until, left.until),
          ]
            .filter(Boolean)
            .join(', ')}
          onPress={open}
          style={{
            flex: 1,
            minHeight: 44,
            gap: 11,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <BankDisc name={connection.bankName} icon={Landmark} />
          <View style={{ flex: 1 }}>
            <T weight={600} numberOfLines={1}>
              {connection.bankName}
            </T>
            {over && (
              <T size={15.5} color={theme.amber} numberOfLines={1}>
                {OVER}
              </T>
            )}
          </View>
        </Press>
        <BankKey connection={connection} over={left === null} onOpen={open} />
      </View>
      {/* Within the week: its year says nothing. */}
      {left?.soon && <RenewSoon until={left.until} today={left.until} onBlue />}
    </View>
  )
}

const OVER = 'Accord terminé'

/** A phone this narrow gets the key's word alone. */
const NARROW = 350

/** A key on the pale blue card: white, never the same blue twice. */
export function WhiteKey({
  icon: Icon,
  label,
  said = label,
  busy = false,
  onPress,
}: {
  icon: LucideIcon
  label: string
  /** For VoiceOver, when the word on the key is not enough. */
  said?: string
  busy?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  return (
    <Press
      sink={0.94}
      disabled={busy}
      accessibilityLabel={said}
      accessibilityState={{ busy, disabled: busy }}
      // 36 points drawn, 44 under the finger.
      hitSlop={4}
      onPress={onPress}
      style={{
        height: 36,
        gap: 7,
        paddingHorizontal: 14,
        borderRadius: 18,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme.primary} />
      ) : (
        !narrow && <Icon size={17} color={theme.primary} strokeWidth={2.4} />
      )}
      <T
        size={16}
        weight={600}
        color={theme.primary}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {label}
      </T>
    </Press>
  )
}

const renewWords = (until: string, today: string) =>
  `À renouveler avant le ${formatShortDay(until, today.slice(0, 4))}`

/**
 * A consent in its last week: what to do, and before when. The owner found
 * days counted down on the card unreadable, ring or figure (2026-12-23).
 */
export function RenewSoon({
  until,
  today,
  onBlue = false,
}: {
  until: string
  today: string
  /** On the pale blue card, where a pale amber turns grey: on white. */
  onBlue?: boolean
}) {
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
        backgroundColor: onBlue
          ? theme.card
          : mix(theme.amber, theme.card, 0.14),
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
      <WhiteKey
        icon={RefreshCw}
        label="Renouveler"
        busy={busy}
        onPress={() =>
          run(() => goToBank(() => renewConsent(connection.id), false))
        }
      />
    )
  if (feedsOf(connection).length === 0)
    return <WhiteKey icon={Link} label="Choisir le compte" onPress={onOpen} />
  return (
    <WhiteKey
      icon={RefreshCw}
      label="Mettre à jour"
      busy={busy}
      onPress={() => run(() => updateBank(connection))}
    />
  )
}
