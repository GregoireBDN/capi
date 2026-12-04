import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PendingClaimDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { PendingClaimSheet } from './PendingClaim'

const api = vi.hoisted(() => ({
  linkedControllerLinkPending: vi.fn(),
  linkedControllerAgreePending: vi.fn(),
  linkedControllerDisputePending: vi.fn(),
  linkedControllerExpenses: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Alex noted « Sam a payé pour moi », 12 €; Sam's cinema 24 €. Synthetic. */
const cinema = {
  transactionId: 'a0000000-0000-4000-8000-000000000020',
  label: 'Cinéma fictif',
  bookingDate: '2026-11-28',
  amountCents: 2400,
  categoryIcon: null,
  categoryColor: null,
}
const claim: PendingClaimDto = {
  claimId: 'a0000000-0000-4000-8000-000000000010',
  contactId: 'a0000000-0000-4000-8000-000000000002',
  otherName: 'Alex Fictif',
  title: 'Cinéma',
  bookedOn: '2026-11-28',
  amountCents: 1200,
  state: 'new',
  disputeNote: null,
  guess: cinema,
}

describe('PendingClaimSheet (#705, « C · Capi trouve »)', () => {
  beforeEach(() => {
    for (const fn of Object.values(api)) fn.mockReset()
    api.linkedControllerLinkPending.mockResolvedValue(ok({}))
    api.linkedControllerAgreePending.mockResolvedValue(ok(undefined))
    api.linkedControllerDisputePending.mockResolvedValue(ok(undefined))
    api.linkedControllerExpenses.mockResolvedValue(ok([cinema]))
  })

  it('proposes Capi’s guess, and « D’accord » links it', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PendingClaimSheet
        claim={claim}
        contactName="Alex"
        onOpenChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Alex vous doit 12,00 €')).toBeInTheDocument()
    expect(screen.getByText('Cinéma fictif')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'D’accord' }))
    expect(api.linkedControllerLinkPending).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { claimId: claim.claimId, transactionId: cinema.transactionId },
      }),
    )
  })

  it('answers without an expense when Capi found none', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PendingClaimSheet
        claim={{ ...claim, guess: null }}
        contactName="Alex"
        onOpenChange={vi.fn()}
      />,
    )
    expect(
      screen.getByText('Aucune trouvée pour l’instant'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'D’accord' }))
    expect(api.linkedControllerAgreePending).toHaveBeenCalledWith(
      expect.objectContaining({ body: { claimId: claim.claimId } }),
    )
    expect(api.linkedControllerLinkPending).not.toHaveBeenCalled()
  })

  it('disputes with a word for the other', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PendingClaimSheet
        claim={claim}
        contactName="Alex"
        onOpenChange={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Contester' }))
    await user.type(screen.getByLabelText('Un mot pour Alex Fictif'), 'Non')
    await user.click(
      screen.getByRole('button', { name: 'Envoyer à Alex Fictif' }),
    )
    expect(api.linkedControllerDisputePending).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { claimId: claim.claimId, note: 'Non' },
      }),
    )
  })
})
