import { centsToInput, parseEurosToCents } from './amounts'
import { currentMonth, formatMonth, isMonth, shiftMonth } from './calendar'

/**
 * A payslip typed by hand or read from its PDF (#791, #792), the same on
 * the web and the phone (#1345): its five figures, what is refused before
 * « Vérifier », and the words of the API's refusals. Information only: a
 * payslip is never income.
 */

export const PAYSLIP_AMOUNTS = [
  ['gross', 'Brut'],
  ['beforeTax', 'Net avant impôt'],
  ['tax', 'Impôt prélevé'],
  ['paid', 'Net payé'],
  ['taxable', 'Net imposable'],
] as const
export type PayslipAmountKey = (typeof PAYSLIP_AMOUNTS)[number][0]

export const EMPLOYER_MAX = 80

/** The form as typed. */
export interface PayslipDraft {
  payMonth: string
  employer: string
  /** `YYYY-MM-DD`, or empty. */
  paidOn: string
  amounts: Record<PayslipAmountKey, string>
}

/** The figures of a payslip, as the API takes and gives them. */
export interface PayslipFields {
  payMonth: string
  employer: string
  grossCents: number
  netBeforeTaxCents: number
  incomeTaxCents: number
  netPaidCents: number
  netTaxableCents: number
  paidOn: string
}

const NO_AMOUNTS: Record<PayslipAmountKey, string> = {
  gross: '',
  beforeTax: '',
  tax: '',
  paid: '',
  taxable: '',
}

/** The month before this one: a payslip is usually entered after. */
export function lastMonth(now: Date = new Date()): string {
  return shiftMonth(currentMonth(now), -1)
}

/** A new payslip's form, for `month` or the month before this one. */
export function newPayslipDraft(month?: string, now?: Date): PayslipDraft {
  return {
    payMonth: month ?? lastMonth(now),
    employer: '',
    paidOn: '',
    amounts: NO_AMOUNTS,
  }
}

/** The form of a payslip being changed, or of one read from a PDF. */
export function payslipDraftOf(payslip: PayslipFields): PayslipDraft {
  return {
    payMonth: payslip.payMonth,
    employer: payslip.employer,
    paidOn: payslip.paidOn,
    amounts: {
      gross: centsToInput(payslip.grossCents),
      beforeTax: centsToInput(payslip.netBeforeTaxCents),
      tax: centsToInput(payslip.incomeTaxCents),
      paid: centsToInput(payslip.netPaidCents),
      taxable: centsToInput(payslip.netTaxableCents),
    },
  }
}

type Cents = Record<PayslipAmountKey, number | null>

function centsOf(draft: PayslipDraft): Cents {
  return Object.fromEntries(
    PAYSLIP_AMOUNTS.map(([key]) => [
      key,
      parseEurosToCents(draft.amounts[key]),
    ]),
  ) as Cents
}

const WRONG = 'Montant invalide.'

/** `over` when the amount is more than the one it comes out of. */
function under(
  cents: number | null,
  ceiling: number | null,
  over: string,
): string | null {
  if (cents === null) return WRONG
  return ceiling !== null && cents > ceiling ? over : null
}

export type PayslipErrors = Record<
  PayslipAmountKey | 'payMonth' | 'employer' | 'paidOn',
  string | null
>

/** What is wrong with each field; null where it is right. */
export function payslipErrors(draft: PayslipDraft): PayslipErrors {
  const cents = centsOf(draft)
  return {
    payMonth: isMonth(draft.payMonth) ? null : 'Choisissez le mois.',
    employer: draft.employer.trim() === '' ? 'Indiquez l’employeur.' : null,
    gross: cents.gross === null || cents.gross <= 0 ? WRONG : null,
    beforeTax: under(cents.beforeTax, cents.gross, 'Plus que le brut.'),
    tax: under(cents.tax, cents.beforeTax, 'Plus que le net avant impôt.'),
    paid: under(cents.paid, cents.gross, 'Plus que le brut.'),
    taxable: cents.taxable === null ? WRONG : null,
    paidOn: draft.paidOn ? null : 'Choisissez le jour du virement.',
  }
}

/** What the API is sent; null while a field is wrong. */
export function payslipFields(draft: PayslipDraft): PayslipFields | null {
  if (Object.values(payslipErrors(draft)).some((error) => error !== null))
    return null
  const cents = centsOf(draft)
  return {
    payMonth: draft.payMonth,
    employer: draft.employer.trim(),
    grossCents: cents.gross!,
    netBeforeTaxCents: cents.beforeTax!,
    incomeTaxCents: cents.tax!,
    netPaidCents: cents.paid!,
    netTaxableCents: cents.taxable!,
    paidOn: draft.paidOn,
  }
}

/**
 * Whether a new payslip offers to move « Salaire prévu » to its net paid
 * (#842): the salary has its category, the amount differs, and the payslip
 * is not older than the salary set now.
 */
export function offersSalary(
  salary:
    | { categoryId: string | null; currentCents: number; since: string | null }
    | undefined,
  fields: Pick<PayslipFields, 'payMonth' | 'netPaidCents'> | null,
): boolean {
  if (!salary?.categoryId || !fields) return false
  return (
    fields.netPaidCents !== salary.currentCents &&
    fields.payMonth >= (salary.since ?? '')
  )
}

/** What the check found, in words; nothing when all is right. */
export function payslipNotices(preview: {
  existingId: string | null
  warnings: readonly string[]
}): string[] {
  return [
    preview.existingId !== null && 'Ce mois a déjà sa fiche de cet employeur.',
    preview.warnings.includes('net_does_not_add_up') &&
      'Net avant impôt − impôt ≠ net payé.',
    preview.warnings.includes('lines_do_not_add_up') &&
      'Les lignes ne retombent pas sur le net.',
  ].filter((text) => text !== false)
}

/** An API refusal: its status, and its own words to tell two apart. */
interface Refusal {
  status: number | null
  apiMessage: string | null
}

/** A French message for a failed write. */
export function payslipSaveMessage(refusal: Refusal | null): string {
  if (refusal?.status === 409) return 'Ce mois a déjà sa fiche de paie.'
  if (refusal?.status === 400) return 'Vérifiez les montants et la date.'
  if (refusal?.status === 404) return 'Cette fiche n’existe plus.'
  return 'Impossible d’enregistrer la fiche de paie.'
}

/**
 * A French message for a payslip PDF that could not be read; `assistant`:
 * « Assistant IA » is on (#1053), so an unknown layout points to Claude.
 */
export function payslipPdfMessage(
  refusal: Refusal | null,
  assistant = false,
): string {
  if (refusal?.status === 400) {
    if (refusal.apiMessage?.startsWith('Unrecognised payslip format')) {
      return assistant
        ? 'Fiche pas encore reconnue : donnez-la à Claude.'
        : 'Fiche pas encore reconnue.'
    }
    return 'PDF illisible.'
  }
  if (refusal?.status === 413) return 'PDF trop lourd (5 Mo au plus).'
  return 'Impossible de lire le PDF.'
}

/** `2026-11` → « Novembre ». */
export function payMonthName(month: string): string {
  return formatMonth(month).replace(/\s\d{4}$/, '')
}
