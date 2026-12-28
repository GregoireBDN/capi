import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS, modulesOf } from '@capi/shared/modules'
import type { WelcomeSummary } from '@capi/shared/welcome'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { ModulesChoice } from './ModulesChoice'

const api = vi.hoisted(() => ({ modulesControllerChoose: vi.fn() }))
vi.mock('#/api', () => api)

const invalidate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate }),
}))

const defaults = MODULE_IDS.map((id) => ({
  id,
  enabled: MODULES[id].defaultOn,
}))

const found: WelcomeSummary = {
  month: null,
  recurring: { count: 6, monthlyCents: 8_700 },
  savedCents: 23_000,
  suggested: ['subscriptions', 'envelopes'],
}

function renderChoice(onDone = vi.fn(), summary?: WelcomeSummary) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ModulesProvider value={defaults}>
        <ModulesChoice summary={summary} onDone={onDone} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
  return onDone
}

const pill = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  api.modulesControllerChoose.mockReset()
  api.modulesControllerChoose.mockResolvedValue({ data: {} })
  invalidate.mockReset()
})

describe('ModulesChoice (#985)', () => {
  it('offers each module without a parent, ticked at its default', () => {
    renderChoice()
    expect(pill('Voir mes abonnements')).toHaveAttribute('aria-pressed', 'true')
    expect(pill('Mettre de côté')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Suivre mon PEA' })).toBeNull()
  })

  it('saves the chosen modules at once, a parent with its children', async () => {
    const onDone = renderChoice()
    await userEvent.click(pill('Voir mes abonnements'))
    await userEvent.click(pill('Suivre mes placements'))
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.modulesControllerChoose).toHaveBeenCalledWith({
      body: {
        enabled: [
          'investments',
          'pea',
          'life-insurance',
          'securities',
          'crypto',
          'forecast',
          'year-review',
        ],
      },
      throwOnError: true,
    })
    expect(invalidate).toHaveBeenCalled()
  })

  it('ticks what Capi found, names it, and saves it (#1536)', async () => {
    const onDone = renderChoice(vi.fn(), found)
    expect(pill('6 abonnements trouvés')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Off by default, ticked because money was set aside.
    expect(pill('Mettre de côté')).toHaveAttribute('aria-pressed', 'true')
    expect(pill('Suivre mes placements')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    // What was found comes first.
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleName(
      '6 abonnements trouvés',
    )
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const { enabled } = api.modulesControllerChoose.mock.calls[0][0].body
    expect(enabled).toEqual(
      expect.arrayContaining(['subscriptions', 'envelopes']),
    )
    expect(enabled).not.toContain('investments')
  })

  it('brings a module’s children with it', () => {
    expect(modulesOf(new Set(['shared-expenses']))).toEqual([
      'shared-expenses',
      'shared-budget',
      'fuel',
    ])
  })
})
