import {
  Button,
  ConfirmDialog,
  DateField,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Label,
  Switch,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileTextIcon, Link2Icon, TriangleAlertIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  PayslipDto,
  PayslipInputDto,
  PayslipPreviewDto,
} from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import { EnvelopeSheet } from '#/components/envelopes/EnvelopeSheet'
import { FormSheetMoreActions } from '#/components/sheets/form-sheet'
import { formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { PayBar } from './PayBar'
import {
  afterPayslipsChanged,
  createPayslip,
  payslipErrorMessage,
  payslipPdfErrorMessage,
  previewPayslip,
  readPayslipPdf,
  removePayslip,
  updatePayslip,
} from './queries'

const AMOUNTS = [
  ['gross', 'Brut'],
  ['beforeTax', 'Net avant impôt'],
  ['tax', 'Impôt prélevé'],
  ['paid', 'Net payé'],
  ['taxable', 'Net imposable'],
] as const
type AmountKey = (typeof AMOUNTS)[number][0]

const EMPTY: Record<AmountKey, string> = {
  gross: '',
  beforeTax: '',
  tax: '',
  paid: '',
  taxable: '',
}

/** The month before `day`'s, `YYYY-MM`: a payslip is usually entered after. */
function lastMonth(today = new Date()): string {
  const d = new Date(Date.UTC(today.getFullYear(), today.getMonth() - 1, 1))
  return d.toISOString().slice(0, 7)
}

/**
 * Adding (two steps: the fields, then what Capi checked and the bank row
 * to link) or changing a payslip. Nothing is linked without the owner's
 * « Relier » switch, and nothing is written before the last ✓.
 */
export function PayslipEditor({
  open,
  onOpenChange,
  payslip,
  initialMonth,
  pdf,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The payslip to change; none to add one. */
  payslip?: PayslipDto
  /** The month a new payslip is for (a month's row). */
  initialMonth?: string
  /** A payslip PDF dropped on « Relevés » (#793): read as the sheet opens. */
  pdf?: File
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [payMonth, setPayMonth] = useState('')
  const [employer, setEmployer] = useState('')
  const [amounts, setAmounts] = useState(EMPTY)
  const [paidOn, setPaidOn] = useState('')
  const [tried, setTried] = useState(false)
  const [preview, setPreview] = useState<PayslipPreviewDto | null>(null)
  const [link, setLink] = useState(true)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const pdfInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTried(false)
    setPreview(null)
    setLink(true)
    if (payslip) {
      setPayMonth(payslip.payMonth)
      setEmployer(payslip.employer)
      setAmounts({
        gross: centsToInput(payslip.grossCents),
        beforeTax: centsToInput(payslip.netBeforeTaxCents),
        tax: centsToInput(payslip.incomeTaxCents),
        paid: centsToInput(payslip.netPaidCents),
        taxable: centsToInput(payslip.netTaxableCents),
      })
      setPaidOn(payslip.paidOn)
    } else {
      setPayMonth(initialMonth ?? lastMonth())
      setAmounts(EMPTY)
      setPaidOn('')
    }
  }, [open, payslip, initialMonth])

  const cents = Object.fromEntries(
    AMOUNTS.map(([key]) => [key, parseEurosToCents(amounts[key])]),
  ) as Record<AmountKey, number | null>
  const errors = {
    payMonth: /^\d{4}-(0[1-9]|1[0-2])$/.test(payMonth)
      ? null
      : 'Choisissez le mois.',
    employer: employer.trim() === '' ? 'Indiquez l’employeur.' : null,
    gross:
      cents.gross === null || cents.gross <= 0 ? 'Montant invalide.' : null,
    beforeTax:
      cents.beforeTax === null
        ? 'Montant invalide.'
        : cents.gross !== null && cents.beforeTax > cents.gross
          ? 'Plus que le brut.'
          : null,
    tax:
      cents.tax === null
        ? 'Montant invalide.'
        : cents.beforeTax !== null && cents.tax > cents.beforeTax
          ? 'Plus que le net avant impôt.'
          : null,
    paid:
      cents.paid === null
        ? 'Montant invalide.'
        : cents.gross !== null && cents.paid > cents.gross
          ? 'Plus que le brut.'
          : null,
    taxable: cents.taxable === null ? 'Montant invalide.' : null,
    paidOn: paidOn ? null : 'Choisissez le jour du virement.',
  }
  const valid = Object.values(errors).every((error) => error === null)

  const input = (): PayslipInputDto => ({
    payMonth,
    employer: employer.trim(),
    grossCents: cents.gross!,
    netBeforeTaxCents: cents.beforeTax!,
    incomeTaxCents: cents.tax!,
    netPaidCents: cents.paid!,
    netTaxableCents: cents.taxable!,
    paidOn,
  })

  const check = useMutation({
    mutationFn: () => previewPayslip(input()),
    onSuccess: (result) => setPreview(result),
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  const save = useMutation({
    mutationFn: () => {
      if (payslip) return updatePayslip(payslip.id, input())
      const proposed = preview?.proposedTransaction
      return createPayslip({
        ...input(),
        transactionId: link && proposed ? proposed.id : null,
      })
    },
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success(payslip ? 'Fiche enregistrée' : 'Fiche ajoutée')
      onOpenChange(false)
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  // #792: the PDF fills the fields, then straight to « Vérifier ».
  const readPdf = useMutation({
    mutationFn: (file: File) => readPayslipPdf(file),
    onSuccess: ({ payslip: read, preview: checked }) => {
      setPayMonth(read.payMonth)
      setEmployer(read.employer)
      setAmounts({
        gross: centsToInput(read.grossCents),
        beforeTax: centsToInput(read.netBeforeTaxCents),
        tax: centsToInput(read.incomeTaxCents),
        paid: centsToInput(read.netPaidCents),
        taxable: centsToInput(read.netTaxableCents),
      })
      setPaidOn(read.paidOn)
      setTried(true)
      setPreview(checked)
    },
    onError: (e) => toast.error(payslipPdfErrorMessage(e)),
  })
  const readPdfNow = readPdf.mutate
  useEffect(() => {
    if (open && pdf && !payslip) readPdfNow(pdf)
  }, [open, pdf, payslip, readPdfNow])
  const unlink = useMutation({
    mutationFn: () => updatePayslip(payslip!.id, { transactionId: null }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Virement délié')
      onOpenChange(false)
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => removePayslip(payslip!.id),
    onSuccess: async () => {
      setConfirmOpen(false)
      onOpenChange(false)
      await afterPayslipsChanged(queryClient)
      toast.success('Fiche supprimée')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  const busy =
    check.isPending ||
    save.isPending ||
    unlink.isPending ||
    remove.isPending ||
    readPdf.isPending

  if (preview && !payslip) {
    const proposed = preview.proposedTransaction
    return (
      <EnvelopeSheet
        open={open}
        onOpenChange={onOpenChange}
        title={employer.trim()}
        actionLabel="Ajouter"
        loading={save.isPending}
        disabled={busy || preview.existingId !== null}
        onSubmit={() => save.mutate()}
      >
        <PreviewSummary
          paid={cents.paid!}
          gross={cents.gross!}
          tax={cents.tax!}
          beforeTax={cents.beforeTax!}
        />
        {preview.existingId !== null && (
          <Notice>Ce mois a déjà sa fiche de cet employeur.</Notice>
        )}
        {preview.warnings.includes('net_does_not_add_up') && (
          <Notice>Net avant impôt − impôt ≠ net payé.</Notice>
        )}
        {proposed ? (
          <Label className="glass-well rounded-card flex min-h-11 items-center gap-3 p-3 font-normal">
            <span className="bg-chart-income/15 text-chart-income grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4">
              <Link2Icon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">Relier au virement</span>
              <span className="text-muted-foreground block text-sm">
                {formatShortDay(proposed.bookingDate)} ·{' '}
                {formatCents(proposed.amountCents)}
              </span>
            </span>
            <Switch checked={link} onCheckedChange={setLink} />
          </Label>
        ) : (
          <p className="text-muted-foreground text-sm">
            Aucun virement de ce montant autour du {formatShortDay(paidOn)}.
          </p>
        )}
        <Button
          type="button"
          variant="secondary"
          outline
          onClick={() => setPreview(null)}
        >
          Modifier
        </Button>
      </EnvelopeSheet>
    )
  }

  return (
    <>
      <EnvelopeSheet
        open={open}
        onOpenChange={onOpenChange}
        title={payslip ? 'Fiche de paie' : 'Nouvelle fiche de paie'}
        actionLabel={payslip ? 'Enregistrer' : 'Vérifier'}
        loading={payslip ? save.isPending : check.isPending}
        disabled={busy}
        onSubmit={() => {
          setTried(true)
          if (!valid) return
          if (payslip) save.mutate()
          else check.mutate()
        }}
      >
        {!payslip && (
          <>
            <Button
              type="button"
              variant="secondary"
              outline
              fullWidth
              iconStart={<FileTextIcon />}
              loading={readPdf.isPending}
              disabled={busy}
              onClick={() => pdfInput.current?.click()}
            >
              Lire le PDF
            </Button>
            <input
              ref={pdfInput}
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) readPdf.mutate(file)
              }}
            />
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field data-invalid={tried && !!errors.payMonth}>
            <FieldLabel htmlFor={`${id}-month`}>Mois</FieldLabel>
            <Input
              id={`${id}-month`}
              type="month"
              value={payMonth}
              onChange={(event) => setPayMonth(event.target.value)}
            />
          </Field>
          <Field data-invalid={tried && !!errors.paidOn}>
            <FieldLabel htmlFor={`${id}-paid-on`}>Payé le</FieldLabel>
            <DateField
              id={`${id}-paid-on`}
              title="Payé le"
              value={paidOn}
              onChange={(day) => setPaidOn(day)}
            />
          </Field>
        </div>
        <Field data-invalid={tried && !!errors.employer}>
          <FieldLabel htmlFor={`${id}-employer`}>Employeur</FieldLabel>
          <Input
            id={`${id}-employer`}
            value={employer}
            maxLength={80}
            autoComplete="organization"
            onChange={(event) => setEmployer(event.target.value)}
          />
          {tried && errors.employer && (
            <FieldError>{errors.employer}</FieldError>
          )}
        </Field>
        {AMOUNTS.map(([key, label]) => (
          <Field key={key} data-invalid={tried && !!errors[key]}>
            <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
            <AmountField
              id={`${id}-${key}`}
              value={amounts[key]}
              onValueChange={(typed) =>
                setAmounts((current) => ({ ...current, [key]: typed }))
              }
            />
            {tried && errors[key] && <FieldError>{errors[key]}</FieldError>}
          </Field>
        ))}
        {payslip && (
          <FormSheetMoreActions>
            {payslip.transaction && (
              <Button
                type="button"
                variant="secondary"
                outline
                disabled={busy}
                onClick={() => unlink.mutate()}
              >
                Délier le virement
              </Button>
            )}
            <Button
              type="button"
              variant="danger"
              outline
              disabled={busy}
              onClick={() => setConfirmOpen(true)}
            >
              Supprimer
            </Button>
          </FormSheetMoreActions>
        )}
      </EnvelopeSheet>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Supprimer cette fiche ?"
        description="Le virement et les revenus ne changent pas."
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="bg-warning/15 rounded-card flex items-center gap-2 p-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      <TriangleAlertIcon className="text-warning" />
      {children}
    </p>
  )
}

function PreviewSummary({
  gross,
  beforeTax,
  tax,
  paid,
}: {
  gross: number
  beforeTax: number
  tax: number
  paid: number
}) {
  return (
    <div className="glass-card rounded-card space-y-2 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-muted-foreground text-sm">Net payé</span>
        <span className="text-lg font-semibold whitespace-nowrap tabular-nums">
          {formatCents(paid)}
        </span>
      </div>
      <PayBar gross={gross} beforeTax={beforeTax} tax={tax} paid={paid} />
    </div>
  )
}
