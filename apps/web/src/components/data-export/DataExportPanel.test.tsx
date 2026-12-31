import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataExportPanel } from './DataExportPanel'

const api = vi.hoisted(() => ({
  dataExportControllerSummary: vi.fn(),
  dataExportControllerDownload: vi.fn(),
  authControllerLogin: vi.fn(),
  passkeysControllerList: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('#/lib/passkeys', () => ({
  passkeysSupported: () => false,
  signInWithPasskey: vi.fn(),
}))
vi.mock('sonner', () => ({ toast }))

const SUMMARY = {
  accounts: 1,
  transactions: 1248,
  budgets: 14,
  envelopes: 3,
  receivables: 9,
  investments: 22,
  since: '2024-03-14',
}

beforeAll(() => {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
  URL.createObjectURL = vi.fn(() => 'blob:fictif')
  URL.revokeObjectURL = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  api.dataExportControllerSummary.mockResolvedValue({
    data: SUMMARY,
    response: new Response(null, { status: 200 }),
  })
})

function renderPanel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <DataExportPanel email="owner@example.test" />
    </QueryClientProvider>,
  )
}

describe('DataExportPanel (#548)', () => {
  it('shows what the archive holds', async () => {
    renderPanel()
    expect(await screen.findByText('1 248')).toBeInTheDocument()
    expect(screen.getByLabelText('1 compte')).toBeInTheDocument()
    expect(screen.getByLabelText('1 248 opérations')).toBeInTheDocument()
    expect(screen.getByText('Depuis mars 2024')).toBeInTheDocument()
    expect(screen.getByText('Opérations')).toBeInTheDocument()
    expect(screen.getByText('Compte')).toBeInTheDocument()
  })

  it('downloads the zip under the name the API gives', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('capi-2026-11-29.zip')
      })
    api.dataExportControllerDownload.mockResolvedValue({
      data: new Blob(['PK']),
      response: new Response(null, {
        status: 200,
        headers: {
          'content-disposition': 'attachment; filename="capi-2026-11-29.zip"',
        },
      }),
    })
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: 'Tout télécharger' }))
    await waitFor(() => expect(click).toHaveBeenCalledOnce())
    expect(api.dataExportControllerDownload).toHaveBeenCalledWith({
      parseAs: 'blob',
      throwOnError: false,
    })
  })

  it('asks to sign in again when the session is not fresh', async () => {
    api.dataExportControllerDownload.mockResolvedValue({
      error: { message: 'Recent authentication required' },
      response: new Response(null, { status: 403 }),
    })
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: 'Tout télécharger' }))
    expect(
      await screen.findByText(/télécharger vos données/),
    ).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
