import { formatMonth } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { PayslipDto } from '#/api/types.gen'
import { BankLink } from '#/salary/BankLink'
import { Cascade } from '#/salary/Cascade'
import { EditPage } from '#/salary/EditPage'
import { PayslipPdf } from '#/salary/PayslipPdf'
import { payslipQuery } from '#/salary/queries'
import { FirstPage } from '#/settle/Parts'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * A payslip opened (#842, « A · Cascade »), a half panel: from the gross
 * down to the net paid, its PDF in the vault, whether it reached the bank;
 * « Modifier » turns to its figures, a page of the same panel.
 */
export default function PayslipPanel() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const read = useQuery(payslipQuery(id))
  // As it was last read: a payslip just deleted stays shown on the way down.
  const [kept, setKept] = useState<PayslipDto | null>(null)
  if (read.data && read.data !== kept) setKept(read.data)
  return (
    <Sheet>
      {kept ? (
        <Pages payslip={kept} />
      ) : (
        read.isError && (
          <LoadError
            error={read.error}
            busy={read.isFetching}
            onRetry={() => void read.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Pages({ payslip }: { payslip: PayslipDto }) {
  const [step, setStep] = useState(0)
  return (
    // « Modifier » and « Retour » turn the page: no finger slides to a form.
    <PanelPages step={step} onStep={setStep} locked>
      {[
        <FirstPage key="payslip" title={formatMonth(payslip.payMonth)}>
          <PayslipPdf payslip={payslip} detailed={payslip.lines.length > 0} />
          <Cascade payslip={payslip} />
          <BankLink payslip={payslip} />
          <Button
            kind="quiet"
            icon={Pencil}
            label="Modifier"
            onPress={() => setStep(1)}
          />
        </FirstPage>,
        // Only while it shows: its fields take the keyboard.
        step === 1 ? (
          <EditPage
            key="edit"
            payslip={payslip}
            onBack={() => {
              Keyboard.dismiss()
              setStep(0)
            }}
          />
        ) : (
          <View key="none" />
        ),
      ]}
    </PanelPages>
  )
}
