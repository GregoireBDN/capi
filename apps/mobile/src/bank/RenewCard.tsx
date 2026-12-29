import { beforeDay, consentLeft } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import { Landmark } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { BankConnectionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { BankDisc } from '#/ui/BankDisc'
import { Card } from '#/ui/Card'
import { PalePill } from '#/ui/PalePill'
import { T } from '#/ui/T'
import { useBanks } from './BankSection'
import { goToBank } from './consent'
import { renewConsent } from './queries'

/**
 * A consent in its last week (#1315, #1650), the web's own: a card like the
 * accounts' above them, the bank, before when, and « Renouveler ». Nothing
 * the rest of the time.
 */
export function RenewCards() {
  const { given } = useBanks()
  const today = currentDay()
  return given.map((connection) => {
    const left = consentLeft(connection, today)
    return left?.soon ? (
      <RenewCard
        key={connection.id}
        connection={connection}
        until={left.until}
      />
    ) : null
  })
}

function RenewCard({
  connection: { id, bankName },
  until,
}: {
  connection: BankConnectionDto
  until: string
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const renew = () => {
    haptic.key()
    setBusy(true)
    void goToBank(() => renewConsent(id), false).finally(() => setBusy(false))
  }
  return (
    <Card
      style={{
        minHeight: 70,
        gap: 13,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <BankDisc name={bankName} icon={Landmark} size={44} />
      <View accessible style={{ flex: 1, gap: 1 }}>
        <T weight={600} numberOfLines={1}>
          {bankName}
        </T>
        <T size={16.5} color={theme.amber} numberOfLines={2}>
          {beforeDay(until)}
        </T>
      </View>
      <PalePill
        word="Renouveler"
        label={`Renouveler l’accès à ${bankName}`}
        busy={busy}
        onPress={renew}
      />
    </Card>
  )
}
