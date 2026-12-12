import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULE_IDS } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { ModulesSettings } from './ModulesSettings'

const api = vi.hoisted(() => ({ modulesControllerSwitch: vi.fn() }))
vi.mock('#/api', () => api)

const invalidate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate }),
}))

const states = (off: ModuleId[] = []) =>
  MODULE_IDS.map((id) => ({ id, enabled: !off.includes(id) }))

function renderPage(off: ModuleId[] = [], highlight?: ModuleId) {
  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <ModulesProvider value={states(off)}>
        <ModulesSettings highlight={highlight} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

const toggle = (name: RegExp) => screen.getByRole('switch', { name })

beforeEach(() => {
  api.modulesControllerSwitch.mockReset()
  invalidate.mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

describe('ModulesSettings (#981)', () => {
  it('shows one switch per module, its few words beside its name', () => {
    renderPage()
    expect(screen.getAllByRole('switch')).toHaveLength(MODULE_IDS.length)
    expect(toggle(/Enveloppes/)).toHaveAccessibleName(/De côté pour un projet/)
  })

  it('groups the modules under titled sections', () => {
    renderPage()
    const savings = screen.getByRole('region', { name: 'Épargne' })
    expect(
      within(savings).getByRole('switch', { name: /Placements/ }),
    ).toBeInTheDocument()
    expect(
      within(savings).getByRole('switch', { name: /Compte-titres/ }),
    ).toBeInTheDocument()
  })

  it('nests a dependent module under its parent, locked while the parent is off', () => {
    renderPage(['shared-expenses', 'shared-budget'])
    const parent = document.getElementById('module-shared-expenses')!
    expect(
      within(parent).getByRole('switch', { name: /Budget partagé/ }),
    ).toBeDisabled()
    expect(toggle(/Dépenses partagées/)).toBeEnabled()
  })

  it('saves a switch at once and reloads what the app shows', async () => {
    api.modulesControllerSwitch.mockResolvedValue({
      data: {
        modules: states(['envelopes']),
        mcpToolsOff: [],
        changed: ['envelopes'],
      },
    })
    renderPage()
    await userEvent.click(toggle(/Enveloppes/))
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'envelopes', enabled: false } }),
    )
    await waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(toggle(/Enveloppes/)).not.toBeChecked()
  })

  it('asks before switching off a parent that takes a child with it', async () => {
    api.modulesControllerSwitch.mockResolvedValue({
      data: {
        modules: states(['shared-expenses', 'shared-budget']),
        mcpToolsOff: [],
        changed: ['shared-expenses', 'shared-budget'],
      },
    })
    renderPage()
    await userEvent.click(toggle(/Dépenses partagées/))
    expect(api.modulesControllerSwitch).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('list', { name: 'S’éteint aussi' }),
    ).toHaveTextContent('Budget partagé')
    expect(dialog).toHaveTextContent('Rien n’est effacé')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Éteindre' }),
    )
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { id: 'shared-expenses', enabled: false },
      }),
    )
    await waitFor(() => expect(toggle(/Budget partagé/)).toBeDisabled())
  })

  it('switches back when the save fails', async () => {
    api.modulesControllerSwitch.mockRejectedValue(new Error('500'))
    renderPage()
    await userEvent.click(toggle(/Salaire/))
    await waitFor(() => expect(toggle(/Salaire/)).toBeChecked())
  })

  it('marks the module whose page sent the user here', () => {
    renderPage(['crypto'], 'crypto')
    expect(document.querySelector('#module-crypto > div')).toHaveClass('ring-2')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
