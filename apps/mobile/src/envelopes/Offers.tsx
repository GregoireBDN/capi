import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ArrowDownLeft, ArrowLeftRight, Receipt } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { offerItems, offerWhere, signedOffer } from '@capi/shared/offers'
import type { OfferKind } from '@capi/shared/offers'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { CountBadge } from '#/ui/CountBadge'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { offersQuery } from './queries'

/** Rows shown before « Voir les … autres »: the screen stays light. */
const SHOWN = 3

/** Each kind's disc: money in green, a transfer blue, an expense orange. */
export const OFFER_LOOKS: Record<
  OfferKind,
  { icon: LucideIcon; tone: keyof Theme & ('income' | 'chart1' | 'expense') }
> = {
  saving: { icon: ArrowDownLeft, tone: 'income' },
  transfer: { icon: ArrowLeftRight, tone: 'chart1' },
  expense: { icon: Receipt, tone: 'expense' },
}

/** An account's name by its id, for an offer's « where ». */
export function useAccountName() {
  const accounts = useQuery(accountsQuery).data ?? []
  return (id: string | null) =>
    accounts.find((account) => account.id === id)?.name ?? ''
}

/**
 * « À ranger » (#428; « A · Une ligne par mouvement », #1095): savings
 * arrived on an account with a split key, transfers out that can carry an
 * envelope's money, expenses an envelope can pay, one white row each; a
 * tap opens its panel. Nothing while the module is off or there is nothing
 * to offer.
 */
export function Offers() {
  const theme = useTheme()
  const on = useModules()('envelopes')
  const offers = useQuery({ ...offersQuery, enabled: on })
  const accountName = useAccountName()
  const [all, setAll] = useState(false)
  if (!on || !offers.data) return null
  const items = offerItems(offers.data)
  if (items.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SectionTitle>À ranger</SectionTitle>
        <CountBadge value={items.length} />
      </View>
      {(all ? items : items.slice(0, SHOWN)).map((item) => {
        const look = OFFER_LOOKS[item.kind]
        const { transactionId, bookingDate } = item.offer.transaction
        const where = offerWhere(item, accountName)
        const day = shortDay(bookingDate)
        return (
          <Row
            key={`${item.kind}-${transactionId}`}
            card
            leading={<Disc icon={look.icon} color={theme[look.tone]} />}
            title={signedOffer(item)}
            subtitle={`${day} · ${where}`}
            onPress={() => {
              haptic.open()
              router.push({
                pathname: '/ranger',
                params: { id: transactionId },
              })
            }}
          />
        )
      })}
      {!all && items.length > SHOWN && (
        <Button
          kind="quiet"
          label={`Voir les ${items.length - SHOWN} autres`}
          onPress={() => {
            haptic.key()
            setAll(true)
          }}
        />
      )}
    </View>
  )
}
