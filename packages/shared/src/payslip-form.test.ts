import { describe, expect, it } from 'vitest'
import {
  lastMonth,
  newPayslipDraft,
  offersSalary,
  payMonthName,
  payslipDraftOf,
  payslipErrors,
  payslipFields,
  payslipNotices,
  payslipPdfMessage,
  payslipSaveMessage,
} from './payslip-form'

// A fictional payslip.
const FIELDS = {
  payMonth: '2026-11',
  employer: 'Employeur Fictif',
  grossCents: 300_000,
  netBeforeTaxCents: 225_000,
  incomeTaxCents: 10_000,
  netPaidCents: 215_000,
  netTaxableCents: 240_000,
  paidOn: '2026-11-28',
}

describe('a payslip’s form', () => {
  it('starts on the month before this one, in Paris', () => {
    expect(lastMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12')
    expect(lastMonth(new Date('2026-01-15T10:00:00Z'))).toBe('2025-12')
    expect(newPayslipDraft('2026-03').payMonth).toBe('2026-03')
  })

  it('reads a payslip into the form and back', () => {
    const draft = payslipDraftOf(FIELDS)
    expect(draft.amounts.gross).toBe('3000')
    expect(payslipFields(draft)).toEqual(FIELDS)
  })

  it('refuses an empty form, field by field', () => {
    const errors = payslipErrors(newPayslipDraft('2026-11'))
    expect(errors.payMonth).toBeNull()
    expect(errors.employer).toBe('Indiquez l’employeur.')
    expect(errors.gross).toBe('Montant invalide.')
    expect(errors.paidOn).toBe('Choisissez le jour du virement.')
    expect(payslipFields(newPayslipDraft('2026-11'))).toBeNull()
  })

  it('refuses a net above what it comes out of', () => {
    const draft = payslipDraftOf(FIELDS)
    const errors = payslipErrors({
      ...draft,
      amounts: {
        ...draft.amounts,
        beforeTax: '3100',
        tax: '3200',
        paid: '4000',
      },
    })
    expect(errors.beforeTax).toBe('Plus que le brut.')
    expect(errors.tax).toBe('Plus que le net avant impôt.')
    expect(errors.paid).toBe('Plus que le brut.')
  })

  it('offers the planned salary only when it would change', () => {
    const salary = { categoryId: 'c', currentCents: 200_000, since: '2026-06' }
    expect(offersSalary(salary, FIELDS)).toBe(true)
    expect(offersSalary({ ...salary, currentCents: 215_000 }, FIELDS)).toBe(
      false,
    )
    expect(offersSalary({ ...salary, since: '2026-12' }, FIELDS)).toBe(false)
    expect(offersSalary({ ...salary, categoryId: null }, FIELDS)).toBe(false)
    expect(offersSalary(salary, null)).toBe(false)
  })

  it('says what the check found', () => {
    expect(payslipNotices({ existingId: null, warnings: [] })).toEqual([])
    expect(
      payslipNotices({
        existingId: 'p',
        warnings: ['net_does_not_add_up', 'lines_do_not_add_up'],
      }),
    ).toHaveLength(3)
  })

  it('words the API’s refusals', () => {
    expect(payslipSaveMessage({ status: 409, apiMessage: null })).toBe(
      'Ce mois a déjà sa fiche de paie.',
    )
    expect(payslipSaveMessage(null)).toBe(
      'Impossible d’enregistrer la fiche de paie.',
    )
    const unknown = {
      status: 400,
      apiMessage: 'Unrecognised payslip format: x',
    }
    expect(payslipPdfMessage(unknown)).toBe('Fiche pas encore reconnue.')
    expect(payslipPdfMessage(unknown, true)).toBe(
      'Fiche pas encore reconnue : donnez-la à Claude.',
    )
    expect(payslipPdfMessage({ status: 400, apiMessage: null })).toBe(
      'PDF illisible.',
    )
    expect(payslipPdfMessage({ status: 413, apiMessage: null })).toBe(
      'PDF trop lourd (5 Mo au plus).',
    )
  })

  it('names a month', () => {
    expect(payMonthName('2026-11')).toBe('Novembre')
  })
})
