import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { askedWhen, RepaymentRequest } from './RepaymentRequest'

const api = vi.hoisted(() => ({
  linkedControllerRepaymentRequest: vi.fn(),
  linkedControllerAskRepayment: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Alex, linked, owes two dinners. Synthetic. */
const ALEX: ContactDto = {
  id: 'a0000000-0000-4000-8000-000000000002',
  name: 'Alex',
  matchLabels: [],
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents: 2899,
  iOweCents: 0,
  alwaysOffset: false,
  alwaysPayAhead: false,
  link: { state: 'linked', email: 'alex@capi.test', userName: 'Alex Fictif' },
}
const claims = [
  {
    id: 'a0000000-0000-4000-8000-000000000010',
    title: 'Dîner',
    bookedOn: '2026-11-19',
    remainingCents: 1101,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000011',
    title: 'Cinéma',
    bookedOn: '2026-11-21',
    remainingCents: 1798,
  },
]
const asked = {
  claims,
  lastRequestedAt: new Date().toISOString(),
  nextAllowedAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
}

describe('RepaymentRequest (#580, « A · Sur la personne »)', () => {
  beforeEach(() => {
    for (const fn of Object.values(api)) fn.mockReset()
    api.linkedControllerRepaymentRequest.mockResolvedValue(
      ok({ claims, lastRequestedAt: null, nextAllowedAt: null }),
    )
    api.linkedControllerAskRepayment.mockResolvedValue(ok(asked))
  })

  it('lists what Alex owes, then sends and shows « Demandé aujourd’hui »', async () => {
    const user = userEvent.setup()
    renderWithClient(<RepaymentRequest contact={ALEX} />)
    await user.click(await screen.findByRole('button', { name: 'Demander' }))
    expect(screen.getByText('Dîner')).toBeInTheDocument()
    expect(screen.getByText('17,98 €')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(api.linkedControllerAskRepayment).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: ALEX.id } }),
    )
    expect(
      await screen.findByText('Demandé aujourd’hui', { exact: false }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Demander' })).toBeNull()
  })

  it('shows nothing for a contact that is not linked, or who owes nothing', async () => {
    const { container } = renderWithClient(
      <RepaymentRequest contact={{ ...ALEX, link: null }} />,
    )
    expect(container).toBeEmptyDOMElement()
    expect(api.linkedControllerRepaymentRequest).not.toHaveBeenCalled()
    api.linkedControllerRepaymentRequest.mockResolvedValue(
      ok({ claims: [], lastRequestedAt: null, nextAllowedAt: null }),
    )
    renderWithClient(<RepaymentRequest contact={ALEX} />)
    await vi.waitFor(() =>
      expect(api.linkedControllerRepaymentRequest).toHaveBeenCalled(),
    )
    expect(screen.queryByRole('button', { name: 'Demander' })).toBeNull()
  })
})

describe('askedWhen', () => {
  const now = new Date('2026-12-04T10:00:00Z')
  it('counts Paris days', () => {
    expect(askedWhen('2026-12-04T07:00:00Z', now)).toBe('aujourd’hui')
    expect(askedWhen('2026-12-03T23:30:00Z', now)).toBe('aujourd’hui')
    expect(askedWhen('2026-12-03T10:00:00Z', now)).toBe('hier')
    expect(askedWhen('2026-11-30T10:00:00Z', now)).toBe('il y a 4 j')
  })
})
