import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULE_IDS, OFFERED_MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { ModuleParts, ModulesSettings } from './ModulesSettings'

const api = vi.hoisted(() => ({ modulesControllerSwitch: vi.fn() }))
vi.mock('#/api', () => api)

const invalidate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate }),
  Link: ({
    params,
    children,
  }: {
    params?: { parent: string }
    children: ReactNode
  }) => <a href={params?.parent}>{children}</a>,
}))

const states = (off: ModuleId[] = []) =>
  MODULE_IDS.map((id) => ({ id, enabled: !off.includes(id) }))

function renderPage(
  off: ModuleId[] = [],
  highlight?: ModuleId,
  parent?: ModuleId,
) {
  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <ModulesProvider value={states(off)}>
        {parent ? (
          <ModuleParts parent={parent} highlight={highlight} />
        ) : (
          <ModulesSettings highlight={highlight} />
        )}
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
  it('shows one row a module without a parent, its few words under it', () => {
    renderPage()
    // Two of them have others in them: their switch is on their own page.
    expect(screen.getAllByRole('switch')).toHaveLength(
      OFFERED_MODULES.length - 2,
    )
    expect(toggle(/Enveloppes/)).toHaveAccessibleName(/De côté pour un projet/)
  })

  it('says a module closed to the account is to come', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ModulesProvider
          value={states(['pea', 'crypto']).map((state) =>
            state.id === 'crypto' ? { ...state, closed: true } : state,
          )}
        >
          <ModuleParts parent="investments" />
        </ModulesProvider>
      </QueryClientProvider>,
    )
    expect(toggle(/^PEA/)).not.toBeChecked()
    expect(screen.queryByRole('switch', { name: /Crypto/ })).toBeNull()
    expect(screen.getByText('Crypto').closest('li')).toHaveTextContent(
      'Bientôt',
    )
  })

  it('groups the modules under titled sections', () => {
    renderPage()
    const savings = screen.getByRole('region', { name: 'Épargne' })
    expect(within(savings).getAllByRole('listitem')).toHaveLength(2)
  })

  it('opens what is in a module on its own page, never a tree (#1646)', () => {
    renderPage(['crypto'])
    expect(screen.queryByText('Compte-titres')).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Placements 3 activés' }),
    ).toHaveAttribute('href', 'investments')
  })

  it('switches a part on with its module, on their page (#1646)', async () => {
    const off: ModuleId[] = [
      'investments',
      'pea',
      'life-insurance',
      'securities',
      'crypto',
    ]
    api.modulesControllerSwitch.mockReturnValue(new Promise(() => {}))
    renderPage(off, undefined, 'investments')
    expect(screen.getAllByRole('switch')).toHaveLength(5)
    expect(toggle(/Placements/)).not.toBeChecked()
    await userEvent.click(toggle(/^PEA/))
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'pea', enabled: true } }),
    )
    await waitFor(() => expect(toggle(/Placements/)).toBeChecked())
    expect(toggle(/Crypto/)).not.toBeChecked()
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
        modules: states(['shared-expenses', 'fuel']),
        mcpToolsOff: [],
        changed: ['shared-expenses', 'fuel'],
      },
    })
    renderPage([], undefined, 'shared-expenses')
    await userEvent.click(toggle(/Remboursements/))
    expect(api.modulesControllerSwitch).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('list', { name: 'S’éteint aussi' }),
    ).toHaveTextContent('Essence')
    expect(dialog).toHaveTextContent('Rien n’est effacé')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Éteindre' }),
    )
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { id: 'shared-expenses', enabled: false },
      }),
    )
    await waitFor(() => expect(toggle(/Remboursements/)).not.toBeChecked())
    expect(toggle(/Essence/)).not.toBeChecked()
  })

  it('switches back when the save fails', async () => {
    api.modulesControllerSwitch.mockRejectedValue(new Error('500'))
    renderPage()
    await userEvent.click(toggle(/Salaire/))
    await waitFor(() => expect(toggle(/Salaire/)).toBeChecked())
  })

  it('marks the module whose page sent the user here', () => {
    renderPage(['crypto'], 'crypto', 'investments')
    expect(document.querySelector('#module-crypto')).toHaveClass(
      'bg-primary/10',
    )
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
