import { formatWholeEuros } from '@capi/shared/money'
import { payMonthName } from '@capi/shared/payslip-form'
import { formatShortDay } from '@capi/shared/period'
import { Check, Clock } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PayslipDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { PalePill } from '#/ui/PalePill'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { linkPayslip } from './link'

/**
 * The month's net paid (« Les mois », #2007): the page's one big figure,
 * black, with no word above it; « La fiche » opens the payslip, where what
 * the gross lost is read. Under it, whether the pay reached the bank.
 * Information only, like the rest of the page.
 */
export function PayFigure({
  payslip,
  onOpen,
}: {
  payslip: PayslipDto
  onOpen: () => void
}) {
  return (
    <BigFigure
      name="Net payé"
      value={formatWholeEuros(payslip.netPaidCents)}
      aside={
        <PalePill more word="La fiche" label="Voir la fiche" onPress={onOpen} />
      }
    >
      <Arrival key={payslip.id} payslip={payslip} />
    </BigFigure>
  )
}

/** « Reçu le 28 nov. », « Reçu le 28 nov. ? » to confirm, or not yet. */
function Arrival({ payslip }: { payslip: PayslipDto }) {
  const theme = useTheme()
  const { transaction, proposedTransaction } = payslip
  if (!transaction && proposedTransaction)
    return <ReceivedKey payslip={payslip} proposed={proposedTransaction} />
  const Icon = transaction ? Check : Clock
  return (
    <View style={LINE}>
      <Icon size={18} color={theme.muted} strokeWidth={2.2} />
      <T size={16.5} color={theme.muted}>
        {transaction
          ? `Reçu le ${formatShortDay(transaction.bookingDate)}`
          : 'Pas encore reçu'}
      </T>
    </View>
  )
}

const LINE = {
  gap: 7,
  paddingHorizontal: 5,
  flexDirection: 'row',
  alignItems: 'center',
} as const

/** Confirms the bank row that looks like this pay's. */
function ReceivedKey({
  payslip,
  proposed,
}: {
  payslip: PayslipDto
  proposed: NonNullable<PayslipDto['proposedTransaction']>
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const day = formatShortDay(proposed.bookingDate)
  return (
    <Press
      sink={0.97}
      disabled={busy}
      accessibilityLabel={`${payMonthName(payslip.payMonth)} arrivé sur le compte le ${day} ?`}
      accessibilityState={{ busy }}
      hitSlop={12}
      onPress={() => {
        setBusy(true)
        void linkPayslip(payslip.id, proposed.id).finally(() => setBusy(false))
      }}
      style={{ ...LINE, alignSelf: 'flex-start', opacity: busy ? 0.6 : 1 }}
    >
      <Clock size={18} color={theme.primary} strokeWidth={2.2} />
      <T size={16.5} weight={600} color={theme.primary}>
        Reçu le {day} ?
      </T>
    </Press>
  )
}
