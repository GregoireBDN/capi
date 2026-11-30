import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EmailSettingsPanel } from './EmailSettingsPanel'

const api = vi.hoisted(() => ({
  emailAdminControllerStatus: vi.fn(),
  emailAdminControllerSendTest: vi.fn(),
}))
vi.mock('#/api', () => api)

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

function renderPanel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <EmailSettingsPanel />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.emailAdminControllerStatus.mockImplementation(() =>
    ok({ admin: true, configured: true, from: 'capi@example.test' }),
  )
})

/** Réglages › Emails (#677). Synthetic addresses only. */
describe('EmailSettingsPanel', () => {
  it('shows the sender and whether SMTP is set up', async () => {
    renderPanel()
    expect(await screen.findByText('capi@example.test')).toBeInTheDocument()
    expect(screen.getByText('Configuré')).toBeInTheDocument()
  })

  it('says where the test email went', async () => {
    api.emailAdminControllerSendTest.mockImplementation(() =>
      ok({ status: 'sent', to: 'owner@example.test' }),
    )
    renderPanel()
    await screen.findByText('capi@example.test')
    await userEvent.click(
      screen.getByRole('button', { name: 'Envoyer un email de test' }),
    )
    expect(
      await screen.findByText('Envoyé à owner@example.test'),
    ).toBeInTheDocument()
  })

  it('names the SMTP failure in French, with its class', async () => {
    api.emailAdminControllerSendTest.mockImplementation(() =>
      ok({ status: 'failed', to: 'owner@example.test', error: 'EAUTH 535' }),
    )
    renderPanel()
    await screen.findByText('capi@example.test')
    await userEvent.click(
      screen.getByRole('button', { name: 'Envoyer un email de test' }),
    )
    expect(
      await screen.findByText('Identifiant ou mot de passe SMTP refusé'),
    ).toBeInTheDocument()
    expect(screen.getByText('EAUTH 535')).toBeInTheDocument()
  })
})
