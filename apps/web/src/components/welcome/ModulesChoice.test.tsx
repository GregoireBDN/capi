import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS } from '@capi/shared/modules'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { ModulesChoice, modulesOf } from './ModulesChoice'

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

function renderChoice(onDone = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ModulesProvider value={defaults}>
        <ModulesChoice onDone={onDone} />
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
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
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

  it('brings a module’s children with it', () => {
    expect(modulesOf(new Set(['shared-expenses']))).toEqual([
      'shared-expenses',
      'shared-budget',
      'fuel',
    ])
  })
})
