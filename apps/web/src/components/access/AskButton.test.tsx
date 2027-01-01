import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessTokenDto, ModuleStateDto } from '#/api/types.gen'
import { ModulesProvider } from '#/lib/modules'
import { AskButton } from './AskButton'
import { AskQuestion } from './AskQuestion'

const api = vi.hoisted(() => ({
  accessTokensControllerList: vi.fn(),
  oAuthConsentControllerGrants: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

/** A synthetic key made for Claude on a Mac. */
const CLAUDE_KEY: AccessTokenDto = {
  id: '30000000-0000-4000-8000-000000000001',
  name: 'Claude sur Mac',
  tokenPrefix: 'fin_pat_AbCd',
  scope: 'read',
  createdAt: '2026-10-01T08:00:00.000Z',
  expiresAt: '2099-01-01T08:00:00.000Z',
  lastUsedAt: null,
  expired: false,
  skillVersion: null,
}

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

function renderWith(node: React.ReactNode, modules: ModuleStateDto[] | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ModulesProvider value={modules}>{node}</ModulesProvider>
    </QueryClientProvider>,
  )
}

const off = (...ids: string[]) =>
  ids.map((id) => ({ id, enabled: false }) as ModuleStateDto)

beforeEach(() => {
  vi.clearAllMocks()
  api.accessTokensControllerList.mockReturnValue(ok([CLAUDE_KEY]))
  api.oAuthConsentControllerGrants.mockReturnValue(ok([]))
})
afterEach(cleanup)

describe('AskButton (#1059)', () => {
  it('opens Claude with the month’s question, no figure in it', async () => {
    renderWith(
      <AskButton phrase="month-review" context={{ month: '2026-11' }} />,
      null,
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Demander' }),
    )
    expect(
      screen.getByText(
        '« Où est parti mon argent en novembre 2026 ? Regarde dans Capi. »',
        {
          normalizer: (text) => text.replace(/\s+/g, ' '),
        },
      ),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: /Claude/ }).getAttribute('href'),
    ).toBe(
      'https://claude.ai/new?q=O%C3%B9%20est%20parti%20mon%20argent%20en%20novembre%202026%C2%A0%3F%20Regarde%20dans%20Capi.',
    )
  })

  it('is absent with « Assistant IA » off, and reads nothing', async () => {
    renderWith(<AskButton phrase="month-review" />, off('assistant'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('button', { name: 'Demander' })).toBeNull()
    expect(api.accessTokensControllerList).not.toHaveBeenCalled()
  })

  it('is absent with the phrase’s own module off', async () => {
    renderWith(<AskButton phrase="month-review" />, off('month-close'))
    renderWith(<AskButton phrase="investments" compact />, off('investments'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('button', { name: /Demander/ })).toBeNull()
  })

  it('shows its fallback while no assistant is connected', async () => {
    api.accessTokensControllerList.mockReturnValue(ok([]))
    renderWith(
      <AskButton phrase="import-pdf" fallback={<span>Trois étapes</span>} />,
      null,
    )
    expect(await screen.findByText('Trois étapes')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Demander' })).toBeNull()
  })
})

describe('AskQuestion (#1900)', () => {
  it('reads as the question it asks, and opens it with the month', async () => {
    renderWith(
      <AskQuestion phrase="month-review" context={{ month: '2026-11' }} />,
      null,
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: /Demander à l’IA Où est parti mon argent\s\?/,
      }),
    )
    expect(
      screen.getByRole('link', { name: /Claude/ }).getAttribute('href'),
    ).toContain(
      encodeURIComponent('Où est parti mon argent en novembre 2026\u00a0?'),
    )
  })

  it('is absent with its modules off or no assistant connected', async () => {
    api.accessTokensControllerList.mockReturnValue(ok([]))
    renderWith(<AskQuestion phrase="month-review" />, null)
    renderWith(<AskQuestion phrase="month-review" />, off('assistant'))
    renderWith(<AskQuestion phrase="month-review" />, off('month-close'))
    await waitFor(() =>
      expect(document.body.textContent).not.toContain('Demander à l’IA'),
    )
  })
})
