import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AutoCapturePage } from './AutoCapturePage'

/** Synthetic data only. */
const api = vi.hoisted(() => ({
  tokens: [] as { id: string; name: string; scope: string }[],
  move: vi.fn(() => Promise.resolve()),
}))

vi.mock('#/components/access-tokens', () => ({
  accessTokensQuery: {
    queryKey: ['tokens'],
    queryFn: () => Promise.resolve(api.tokens),
  },
}))
vi.mock('#/components/access', () => ({
  ConnectSheet: () => null,
  StepDialog: ({
    open,
    label,
    title,
    children,
    action,
  }: {
    open: boolean
    label: string
    title: string
    children: React.ReactNode
    action?: React.ReactNode
  }) =>
    open ? (
      <div role="dialog" aria-label={label}>
        <h2>{title}</h2>
        {children}
        {action}
      </div>
    ) : null,
}))
vi.mock('#/components/app-shell', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('#/lib/queries', () => ({
  accountsQuery: {
    queryKey: ['accounts'],
    queryFn: () =>
      Promise.resolve([
        { id: 'a1', name: 'Courant', type: 'checking', archivedAt: null },
        { id: 'a2', name: 'Titres', type: 'meal_voucher', archivedAt: null },
        { id: 'a3', name: 'Livret', type: 'savings', archivedAt: null },
      ]),
  },
}))
vi.mock('./queries', () => ({
  captureCardsQuery: {
    queryKey: ['cards'],
    queryFn: () =>
      Promise.resolve([{ id: 'c1', name: 'Visa test', accountId: 'a1' }]),
  },
  moveCard: api.move,
  forgetCard: vi.fn(),
  refreshAfterCapture: () => Promise.resolve(),
}))

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AutoCapturePage />
    </QueryClientProvider>,
  )
}

describe('AutoCapturePage (#1018)', () => {
  beforeEach(() => {
    api.tokens = []
    api.move.mockClear()
  })

  it('says whether a capture key is active', async () => {
    setup()
    expect(await screen.findByText('Pas encore de clé')).toBeInTheDocument()
  })

  it('shows an active key', async () => {
    api.tokens = [{ id: 't1', name: 'Téléphone', scope: 'capture' }]
    setup()
    expect(await screen.findByText('Clé active')).toBeInTheDocument()
  })

  it('shows every Apple Pay step on one screen', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /Apple Pay/ }))
    const dialog = screen.getByRole('dialog', { name: 'Apple Pay' })
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(4)
    expect(dialog).toHaveTextContent('Exécuter immédiatement')
    expect(
      within(dialog).getByRole('link', { name: 'Ouvrir Raccourcis' }),
    ).toHaveAttribute('href', 'shortcuts://')
  })

  it('shows how to share a screenshot or a receipt (#1020)', async () => {
    setup()
    fireEvent.click(
      await screen.findByRole('button', { name: /Capture d’écran ou ticket/ }),
    )
    const dialog = screen.getByRole('dialog', {
      name: 'Capture d’écran ou ticket',
    })
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(4)
    expect(dialog).toHaveTextContent('Capi · capture')
  })

  it('moves a card to another account a card draws on', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /Visa test/ }))
    const dialog = screen.getByRole('dialog', { name: 'Visa test' })
    // A savings account is no card's.
    expect(within(dialog).queryByRole('radio', { name: 'Livret' })).toBeNull()
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Titres' }))
    await waitFor(() => expect(api.move).toHaveBeenCalledWith('c1', 'a2'))
  })
})
