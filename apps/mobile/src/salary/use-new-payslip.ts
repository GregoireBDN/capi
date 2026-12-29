import {
  newPayslipDraft,
  offersSalary,
  payslipDraftOf,
  payslipFields,
} from '@capi/shared/payslip-form'
import type { PayslipDraft } from '@capi/shared/payslip-form'
import { payslipFiling } from '@capi/shared/payslip-vault'
import { useEffect, useState } from 'react'
import { fileInVault } from '#/add/queries'
import type {
  CreatePayslipDto,
  PayslipInputDto,
  PayslipPreviewDto,
  SalaryDto,
} from '#/api/types.gen'
import { sendBudget } from '#/budget/queries'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'
import { useModules } from '#/lib/queries'
import { toastFailed } from '#/ui/Toast'
import { pdfFailure, payslipFailure, usePayslipAct } from './link'
import { handedPdf } from './open'
import { createPayslip, previewPayslip, readPayslipPdf } from './queries'

/** What a PDF gives beyond the five figures (#842): kept for « Ajouter ». */
type Details = Pick<
  PayslipInputDto,
  'lines' | 'incomeTaxRate' | 'employerChargesCents' | 'employerCostCents'
>

const detailsOf = (read: PayslipInputDto): Details => ({
  lines: read.lines ?? [],
  incomeTaxRate: read.incomeTaxRate ?? null,
  employerChargesCents: read.employerChargesCents ?? null,
  employerCostCents: read.employerCostCents ?? null,
})

/**
 * Adds the payslip; then, best effort (the payslip is added whatever
 * follows), moves « Salaire prévu » to its net paid and keeps its PDF.
 */
async function addPayslip({
  body,
  salaryCategoryId,
  pdf,
}: {
  body: CreatePayslipDto
  /** The salary's category when it follows; none: left as it is. */
  salaryCategoryId?: string | null
  pdf: PickedFile | null
}) {
  await createPayslip(body)
  if (salaryCategoryId)
    await sendBudget({
      categoryId: salaryCategoryId,
      month: body.payMonth,
      cents: body.netPaidCents,
    }).catch(() => toastFailed('Salaire prévu pas changé'))
  if (pdf)
    await fileInVault(pdf, payslipFiling(body.payMonth)).catch(() =>
      toastFailed('PDF pas gardé dans le coffre'),
    )
}

/**
 * The first step of a new payslip: its fields, typed or read from its PDF
 * (which goes straight to the check), and what Capi checked of them.
 */
function useFields(month: string | undefined, assistant: boolean) {
  const [draft, setDraft] = useState<PayslipDraft>(() => newPayslipDraft(month))
  const [tried, setTried] = useState(false)
  const [details, setDetails] = useState<Details | null>(null)
  const [pdf, setPdf] = useState<PickedFile | null>(null)
  const [preview, setPreview] = useState<PayslipPreviewDto | null>(null)
  const [busy, setBusy] = useState<'pdf' | 'check' | null>(null)
  const fields = payslipFields(draft)

  async function read(file: PickedFile | undefined) {
    if (!file) return
    setBusy('pdf')
    try {
      const reading = await readPayslipPdf(file)
      setPdf(file)
      setDraft(payslipDraftOf(reading.payslip))
      setDetails(detailsOf(reading.payslip))
      setTried(true)
      setPreview(reading.preview)
      haptic.done()
    } catch (failure) {
      haptic.refused()
      toastFailed(pdfFailure(failure, assistant))
    } finally {
      setBusy(null)
    }
  }
  const [handed] = useState(handedPdf)
  // A payslip among the documents of « La suite »: read as the panel opens.
  useEffect(() => {
    void read(handed?.file)
    // Only as it opens.
  }, [])

  async function check() {
    setTried(true)
    if (!fields) return haptic.refused()
    setBusy('check')
    try {
      setPreview(await previewPayslip({ ...fields, ...details }))
    } catch (failure) {
      haptic.refused()
      toastFailed(payslipFailure(failure))
    } finally {
      setBusy(null)
    }
  }

  return {
    draft,
    tried,
    fields,
    details,
    pdf,
    onAdded: handed?.onAdded,
    preview,
    busy,
    change: (change: Partial<PayslipDraft>) =>
      setDraft({ ...draft, ...change }),
    pick: () => pickFiles('pdf').then((files) => read(files.at(0))),
    check,
    /** Back to the fields: what was checked is checked again. */
    edit: () => setPreview(null),
  }
}

/**
 * A new payslip in two steps (#791, #792): the fields, then what Capi
 * checked. Nothing is written before « Ajouter »; the PDF read is then kept
 * in the vault, and « Salaire prévu » follows the net paid when the owner
 * leaves it ticked.
 */
export function useNewPayslip(month?: string, salary?: SalaryDto) {
  const isOn = useModules()
  const act = usePayslipAct()
  const form = useFields(month, isOn('assistant'))
  const [link, setLink] = useState(true)
  const [follow, setFollow] = useState(true)
  const { fields, details, preview, pdf, onAdded } = form
  const offered = offersSalary(salary, fields)

  const add = () => {
    if (!fields || !preview) return
    const proposed = preview.proposedTransaction
    void act.run(
      () =>
        addPayslip({
          body: {
            ...fields,
            ...details,
            transactionId: link && proposed ? proposed.id : null,
          },
          salaryCategoryId: offered && follow ? salary?.categoryId : null,
          pdf: isOn('documents') ? pdf : null,
        }).then(onAdded),
      'Fiche ajoutée',
    )
  }

  return {
    ...form,
    link,
    setLink,
    lines: details?.lines ?? [],
    salary: offered ? { follow } : null,
    setFollow,
    error: act.error,
    adding: act.busy,
    add,
  }
}
