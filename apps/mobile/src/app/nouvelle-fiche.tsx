import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { FileText, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { isMonth } from '@capi/shared/calendar'
import { CheckPage } from '#/salary/CheckPage'
import { PayslipForm } from '#/salary/PayslipForm'
import { payslipsQuery } from '#/salary/queries'
import { useNewPayslip } from '#/salary/use-new-payslip'
import { FirstPage } from '#/settle/Parts'
import { Button } from '#/ui/Button'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * A new payslip, a half panel in two pages. It opens on « Lire le PDF »
 * alone (#1284: the PDF fills the fields and goes straight on), « Saisir à
 * la main » a tap under it; then what Capi checked and the bank row to
 * link. `?month=` when a month of the year asked.
 */
export default function NewPayslipPanel() {
  const params = useLocalSearchParams<{ month?: string }>()
  const month = params.month && isMonth(params.month) ? params.month : undefined
  const salary = useQuery(payslipsQuery()).data?.salary
  const form = useNewPayslip(month, salary)
  const { fields, preview } = form
  const [byHand, setByHand] = useState(false)
  const checked = fields !== null && preview !== null
  // Until a PDF is read or the owner chose to type: the PDF first.
  const start = !byHand && !form.pdf
  return (
    <Sheet>
      {/* « Vérifier » and « Modifier » turn the page, never a finger. */}
      <PanelPages step={checked ? 1 : 0} onStep={() => undefined} locked>
        {[
          <FirstPage key="fields" title="Nouvelle fiche de paie">
            <Button
              kind={start ? undefined : 'quiet'}
              icon={FileText}
              label="Lire le PDF"
              busy={form.busy === 'pdf'}
              disabled={form.busy !== null}
              onPress={() => void form.pick()}
            />
            {start ? (
              <Button
                kind="quiet"
                icon={Pencil}
                label="Saisir à la main"
                disabled={form.busy !== null}
                onPress={() => setByHand(true)}
              />
            ) : (
              <>
                <PayslipForm
                  draft={form.draft}
                  tried={form.tried}
                  onChange={form.change}
                />
                <Button
                  label="Vérifier"
                  busy={form.busy === 'check'}
                  disabled={form.busy !== null}
                  onPress={() => void form.check()}
                />
              </>
            )}
          </FirstPage>,
          checked ? (
            <CheckPage
              key="check"
              fields={fields}
              lines={form.lines}
              preview={preview}
              link={form.link}
              salary={form.salary}
              busy={form.adding}
              error={form.error}
              onLink={form.setLink}
              onSalary={form.setFollow}
              onAdd={form.add}
              onBack={form.edit}
            />
          ) : (
            <View key="none" />
          ),
        ]}
      </PanelPages>
    </Sheet>
  )
}
