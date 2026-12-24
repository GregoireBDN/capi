import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SharedLineDto } from '#/api/types.gen'
import { SharedLineEditor } from './SharedLineForm'
import type { SharedLineTarget } from './SharedLineForm'

const api = vi.hoisted(() => ({
  sharedBudgetsControllerCreateLine: vi.fn(),
  sharedBudgetsControllerUpdateLine: vi.fn(),
  sharedBudgetsControllerEndLine: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const BUDGET = '00000000-0000-4000-8000-000000000001'

/** Synthetic figures only. */
const line: SharedLineDto = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Sorties',
  icon: 'beer',
  color: '#e87ba4',
  targetCents: 20_000,
  effectiveFrom: '2026-10',
  meCents: 9_500,
  partnerCents: 13_000,
  spentCents: 22_500,
  remainingCents: -2_500,
  comparedCents: 20_000,
  paceCents: 12_000,
  status: 'over',
  categoryIds: [],
  shareDetail: false,
  partnerShares: false,
}

function show(target: SharedLineTarget, onClose = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SharedLineEditor
        budgetId={BUDGET}
        month="2026-11"
        target={target}
        onClose={onClose}
      />
    </QueryClientProvider>,
  )
  return onClose
}

describe('SharedLineEditor (#1267)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const call of Object.values(api)) {
      call.mockResolvedValue({
        data: undefined,
        response: { ok: true, status: 204 },
      })
    }
  })

  it('adds a line with its name, icon and target, from the month shown', async () => {
    const user = userEvent.setup()
    const onClose = show({})
    expect(screen.queryByRole('button', { name: /Arrêter/ })).toBeNull()
    await user.type(screen.getByLabelText('Nom'), 'Vacances')
    await user.type(screen.getByLabelText('Objectif par mois'), '300')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api.sharedBudgetsControllerCreateLine).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          budgetId: BUDGET,
          month: '2026-11',
          name: 'Vacances',
          icon: 'shopping-cart',
          targetCents: 30_000,
        },
      }),
    )
  })

  it('refuses a line without a name', async () => {
    const user = userEvent.setup()
    show({})
    await user.type(screen.getByLabelText('Objectif par mois'), '300')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))
    expect(screen.getByText('Un nom')).toBeVisible()
    expect(api.sharedBudgetsControllerCreateLine).not.toHaveBeenCalled()
  })

  it('changes a line, and stops it only once confirmed', async () => {
    const user = userEvent.setup()
    const onClose = show({ line })
    expect(screen.getByLabelText('Nom')).toHaveValue('Sorties')
    await user.click(screen.getByRole('button', { name: 'Arrêter Sorties' }))
    expect(api.sharedBudgetsControllerEndLine).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api.sharedBudgetsControllerEndLine).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { lineId: line.id, month: '2026-11' },
      }),
    )
  })
})
