import { giftCardEndsSoon } from '@capi/shared/account-page'
import { leftShare } from '@capi/shared/dashboard'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { Plus, Receipt } from 'lucide-react-native'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Meter } from '#/ui/Meter'
import { T } from '#/ui/T'
import { Latest } from './Latest'
import { addOn } from './open'

/**
 * A gift card's page (#941, the owner's « B · Jauge »): what is left as the
 * big figure, « sur 200 € », one bar that empties, its last day, amber in
 * its last month; then « Un achat » and its purchases. A closed card only
 * shows.
 */
export function GiftCardPage({
  account,
  today,
}: {
  account: AccountDto
  today: string
}) {
  const theme = useTheme()
  const closed = account.archivedAt !== null
  const left = formatWholeEuros(account.balanceCents ?? 0)
  const of =
    account.creditCents == null
      ? null
      : `sur ${formatWholeEuros(account.creditCents)}`
  const soon =
    !closed &&
    account.expiresOn !== null &&
    giftCardEndsSoon(account.expiresOn, today)
  const end = closed
    ? 'Fermée'
    : account.expiresOn === null
      ? null
      : `Jusqu’au ${formatShortDay(account.expiresOn, today.slice(0, 4))}`
  return (
    <>
      <View style={{ gap: 12 }}>
        <BigFigure label="Sur la carte" value={left}>
          {of && (
            <T
              size={16.5}
              color={theme.muted}
              style={{ marginTop: -6, paddingHorizontal: 5 }}
            >
              {of}
            </T>
          )}
        </BigFigure>
        <Meter
          value={leftShare(account)}
          max={100}
          color={theme.chart5}
          label="Reste sur la carte"
          valueText={of ? `${left} ${of}` : left}
        />
        {end && (
          <T
            weight={soon ? 600 : 400}
            color={soon ? theme.amber : theme.muted}
            style={{ paddingHorizontal: 5 }}
          >
            {end}
          </T>
        )}
      </View>
      {!closed && (
        <Button
          icon={Plus}
          label="Un achat"
          onPress={() => addOn(account.id)}
        />
      )}
      <Latest
        account={account}
        title="Achats"
        count={20}
        everyDate
        empty="Pas encore d’achat"
        emptyIcon={Receipt}
      />
    </>
  )
}
