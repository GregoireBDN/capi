import { formatShortDay } from '@capi/shared/period'
import { Check, Clock } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PayslipDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { linkPayslip } from './link'

function Said({
  icon: Icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: string
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={17} color={color} />
      <T size={16} color={theme.muted}>
        {children}
      </T>
    </View>
  )
}

/** On the bank: the day; a row that looks like it: confirm it; else waiting. */
export function BankLink({ payslip }: { payslip: PayslipDto }) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const proposed = payslip.proposedTransaction
  if (payslip.transaction)
    return (
      <Said icon={Check} color={theme.income}>
        {`Arrivé sur le compte le ${formatShortDay(payslip.transaction.bookingDate)}`}
      </Said>
    )
  if (!proposed)
    return (
      <Said icon={Clock} color={theme.muted}>
        Pas encore arrivé sur le compte
      </Said>
    )
  return (
    <Button
      kind="quiet"
      icon={Check}
      busy={busy}
      label={`Reçu le ${formatShortDay(proposed.bookingDate)} ?`}
      onPress={() => {
        setBusy(true)
        void linkPayslip(payslip.id, proposed.id).finally(() => setBusy(false))
      }}
    />
  )
}
