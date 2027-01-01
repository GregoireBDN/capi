import { useQuery } from '@tanstack/react-query'
import { monthDayLabel } from '@capi/shared/monthly-charges'
import { QUESTIONS } from '@capi/shared/questions'
import { View } from 'react-native'
import type { ContactDto, ContactSharedItemDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { contactOwedQuery, stopContactCharge } from './queries'

/** Asks before stopping a charge they pay every month (#1027). */
function askStop(item: ContactSharedItemDto, chargeId: string) {
  const stop = () =>
    void stopContactCharge(chargeId).then(
      () => {
        haptic.done()
        toast({ text: `Arrêté · ${item.name}` })
      },
      (error: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(error))
      },
    )
  ask({
    question: QUESTIONS.stopCharge(item.name, !item.startsOn),
    run: stop,
  })
}

/**
 * « Payé par Camille »: what they pay every month from their own account,
 * the owner's part noted by Capi (#1027). A page of settings: the day, never
 * the amount; a tap offers to stop one (the debts already noted stay).
 */
export function ContactCharges({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const owed = useQuery(contactOwedQuery(contact.id))
  const charges = (owed.data?.sharedItems ?? []).flatMap((item) =>
    item.contactChargeId ? [{ item, id: item.contactChargeId }] : [],
  )
  if (charges.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>{`Payé par ${contact.name}`}</SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {charges.map(({ item, id }) => (
          <Row
            key={id}
            slim
            picks
            leading={<Disc monogram={item.name} color={item.categoryColor} />}
            title={item.name}
            amount={
              <T size={16.5} color={theme.muted}>
                {item.startsOn
                  ? `dès le ${shortDay(item.startsOn)}`
                  : monthDayLabel(item.dayOfMonth ?? 31)}
              </T>
            }
            onPress={() => askStop(item, id)}
          />
        ))}
      </Card>
    </View>
  )
}
