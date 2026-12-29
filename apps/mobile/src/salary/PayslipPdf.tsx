import { payslipDocumentOf, payslipFiling } from '@capi/shared/payslip-vault'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FilePlus, FileText, Lock } from 'lucide-react-native'
import { useState } from 'react'
import { fileInVault } from '#/add/queries'
import type { PayslipDto } from '#/api/types.gen'
import { afterVault, documentsQuery, vaultQuery } from '#/documents/queries'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { refreshAll, useModules } from '#/lib/queries'
import { Button } from '#/ui/Button'
import { toast } from '#/ui/Toast'
import { pdfFailure } from './link'
import { readPayslipPdf, updatePayslip } from './queries'

/** The panel closes on the vault's own page: the lock, or the PDF. */
function leaveFor(page: '/documents' | `/documents/${string}`) {
  haptic.open()
  router.back()
  router.navigate(page)
}

/**
 * Keeps a month's PDF: read first (another month's is refused), its lines
 * given to a payslip typed by hand (the figures stay), then sealed in the
 * vault under its month. What it answers is said in a toast.
 */
async function addPdf(
  payslip: PayslipDto,
  detailed: boolean,
  assistant: boolean,
) {
  const file = (await pickFiles('pdf')).at(0)
  if (!file) return null
  const reading = await readPayslipPdf(file).catch((failure: unknown) => {
    return pdfFailure(failure, assistant)
  })
  if (typeof reading === 'string') return reading
  const read = reading.payslip
  if (read.payMonth !== payslip.payMonth)
    return 'C’est la fiche d’un autre mois'
  try {
    if (!detailed)
      await updatePayslip(payslip.id, {
        lines: read.lines ?? [],
        incomeTaxRate: read.incomeTaxRate ?? null,
        employerChargesCents: read.employerChargesCents ?? null,
        employerCostCents: read.employerCostCents ?? null,
      })
    await fileInVault(file, payslipFiling(payslip.payMonth))
    return 'PDF gardé'
  } catch {
    return 'Pas rangé dans le coffre, réessaie'
  } finally {
    // The lines may be saved even when the vault refused the file.
    await Promise.all([refreshAll(), afterVault()])
  }
}

/**
 * The month's PDF (#842, #789), on top of the payslip: « Voir le PDF » goes
 * to it in the vault (closed: to its lock). No PDF of that month yet:
 * « Ajouter le PDF » keeps one. Nothing without the documents module.
 */
export function PayslipPdf({
  payslip,
  detailed,
}: {
  payslip: PayslipDto
  /** Its lines were read: a PDF added only goes to the vault. */
  detailed: boolean
}) {
  const isOn = useModules()
  const on = isOn('documents')
  const vault = useQuery({ ...vaultQuery, enabled: on })
  const open = vault.data?.open === true
  const documents = useQuery({ ...documentsQuery, enabled: on && open })
  const [busy, setBusy] = useState(false)
  if (!on || !vault.data) return null
  const kept =
    open && documents.data
      ? payslipDocumentOf(documents.data, payslip.payMonth)
      : undefined
  if (kept)
    return (
      <Button
        kind="quiet"
        icon={FileText}
        label="Voir le PDF"
        onPress={() => leaveFor(`/documents/${kept.id}`)}
      />
    )
  // Closed with documents inside: this month's may be one of them.
  if (!open && vault.data.count > 0)
    return (
      <Button
        kind="quiet"
        icon={Lock}
        label="Voir le PDF"
        onPress={() => leaveFor('/documents')}
      />
    )
  if (open && !documents.data) return null
  return (
    <Button
      kind="quiet"
      icon={FilePlus}
      label="Ajouter le PDF"
      busy={busy}
      onPress={() => {
        setBusy(true)
        void addPdf(payslip, detailed, isOn('assistant'))
          .then((said) => {
            if (said === null) return
            const kept = said === 'PDF gardé'
            if (kept) haptic.done()
            else haptic.refused()
            toast({ text: said, tone: kept ? 'done' : 'failed' })
          })
          .finally(() => setBusy(false))
      }}
    />
  )
}
