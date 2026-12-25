import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayslipPdfReadingDto } from '#/api/types.gen'
import { fail, ok, renderWithClient } from '#/components/import/test-fixtures'
import { PayslipEditor } from './PayslipEditor'

const api = vi.hoisted(() => ({
  payslipsControllerRead: vi.fn(),
  payslipsControllerPreview: vi.fn(),
  payslipsControllerCreate: vi.fn(),
  payslipsControllerUpdate: vi.fn(),
  payslipsControllerRemove: vi.fn(),
  payslipsControllerList: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

// Synthetic payslip only.
const reading: PayslipPdfReadingDto = {
  payslip: {
    payMonth: '2026-03',
    employer: 'Employeur Fictif',
    grossCents: 321_045,
    netBeforeTaxCents: 249_812,
    incomeTaxCents: 11_241,
    netPaidCents: 238_571,
    netTaxableCents: 260_133,
    paidOn: '2026-03-31',
  },
  preview: {
    existingId: null,
    warnings: ['net_does_not_add_up'],
    proposedTransaction: null,
  },
}

function pdf() {
  return new File(['%PDF-1.4'], 'fiche.pdf', { type: 'application/pdf' })
}

function setup() {
  const user = userEvent.setup()
  renderWithClient(<PayslipEditor open onOpenChange={() => {}} />)
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  return { user, input }
}

describe('PayslipEditor › Lire le PDF (#792)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads the PDF and goes straight to the check', async () => {
    api.payslipsControllerRead.mockResolvedValue(ok(reading))
    const { user, input } = setup()
    expect(screen.getByRole('button', { name: 'Lire le PDF' })).toBeVisible()
    await user.upload(input, pdf())
    expect(api.payslipsControllerRead).toHaveBeenCalledWith({
      body: { file: expect.any(File) },
      throwOnError: false,
    })
    expect(await screen.findByText('Employeur Fictif')).toBeVisible()
    expect(
      screen.getByText('Net avant impôt − impôt ≠ net payé.'),
    ).toBeVisible()
    expect(api.payslipsControllerPreview).not.toHaveBeenCalled()
  })

  it('fills the fields to correct when they break a rule', async () => {
    api.payslipsControllerRead.mockResolvedValue(
      ok({ ...reading, preview: null }),
    )
    const { user, input } = setup()
    await user.upload(input, pdf())
    expect(await screen.findByDisplayValue('Employeur Fictif')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Vérifier' })).toBeVisible()
  })

  it('sends an unknown payslip to Claude', async () => {
    api.payslipsControllerRead.mockResolvedValue(
      fail(400, 'Unrecognised payslip format: give it to Claude'),
    )
    const { user, input } = setup()
    await user.upload(input, pdf())
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Fiche pas encore reconnue.'),
    )
  })

  it('opens on the PDF and keeps typing by hand a tap away (#1284)', async () => {
    const { user } = setup()
    expect(screen.queryByLabelText('Employeur')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Saisir à la main' }))
    expect(screen.getByLabelText('Employeur')).toBeVisible()
    expect(screen.getByLabelText('Net payé')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Lire le PDF' })).toBeVisible()
  })
})
