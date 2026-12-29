import { payslipDraftOf, payslipFields } from '@capi/shared/payslip-form'
import { ChevronLeft, Trash2, Unlink } from 'lucide-react-native'
import { useState } from 'react'
import type { PayslipDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { FirstPage, Refusal } from '#/settle/Parts'
import { Button } from '#/ui/Button'
import { usePayslipAct } from './link'
import { PayslipForm } from './PayslipForm'
import { removePayslip, updatePayslip } from './queries'

/**
 * A payslip's figures changed, its bank row let go, or the payslip deleted
 * (the bank row and the income never change). A page of its panel.
 */
export function EditPage({
  payslip,
  onBack,
}: {
  payslip: PayslipDto
  onBack: () => void
}) {
  const [draft, setDraft] = useState(() => payslipDraftOf(payslip))
  const [tried, setTried] = useState(false)
  const act = usePayslipAct()
  const fields = payslipFields(draft)
  return (
    <FirstPage title="Modifier la fiche">
      <PayslipForm
        draft={draft}
        tried={tried}
        onChange={(change) => setDraft({ ...draft, ...change })}
      />
      <Refusal error={act.error} />
      <Button
        label="Enregistrer"
        busy={act.busy}
        onPress={() => {
          setTried(true)
          if (fields)
            void act.run(
              () => updatePayslip(payslip.id, fields),
              'Fiche enregistrée',
            )
        }}
      />
      <Button
        kind="quiet"
        icon={ChevronLeft}
        label="Retour"
        disabled={act.busy}
        onPress={onBack}
      />
      {payslip.transaction && (
        <Button
          kind="quiet"
          icon={Unlink}
          label="Délier le virement"
          disabled={act.busy}
          onPress={() =>
            void act.run(
              () => updatePayslip(payslip.id, { transactionId: null }),
              'Virement délié',
            )
          }
        />
      )}
      <Button
        kind="danger"
        icon={Trash2}
        label="Supprimer"
        disabled={act.busy}
        onPress={() =>
          ask({
            title: 'Supprimer cette fiche ?',
            about: 'Le virement et les revenus ne changent pas.',
            action: 'Supprimer',
            run: () =>
              void act.run(() => removePayslip(payslip.id), 'Fiche supprimée'),
          })
        }
      />
    </FirstPage>
  )
}
