import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AccountSource, BankFeed } from '@capi/shared/account-source'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SourceSheet } from './SourceSheet'
import type { SourceSheetProps } from './SourceSheet'

const api = vi.hoisted(() => ({
  accountsControllerUpdate: vi.fn(),
  bankConnectionsControllerFeed: vi.fn(),
  bankConnectionsControllerRenew: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })
const fail = (status: number) => ({
  error: {},
  response: { ok: false, status },
})

const feed: BankFeed = {
  connectionId: 'bank-1',
  connectedAccountId: 'opened-1',
  bankName: 'Banque Démo',
  label: 'Compte courant',
}
const linked: AccountSource = { kind: 'bank', feed, renew: false }

function sheet(props: Partial<SourceSheetProps> = {}) {
  const onClose = vi.fn()
  const onLinkBank = vi.fn()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <SourceSheet
        open
        onClose={onClose}
        accountId="account-1"
        source={linked}
        available
        feeds={[]}
        statements={3}
        onLinkBank={onLinkBank}
        {...props}
      />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), onClose, onLinkBank }
}

const choice = (name: RegExp) => screen.getByRole('radio', { name })
const save = (name = 'Enregistrer') => screen.getByRole('button', { name })

beforeEach(() => {
  vi.clearAllMocks()
  api.accountsControllerUpdate.mockResolvedValue(ok({}))
  api.bankConnectionsControllerFeed.mockResolvedValue(ok({}))
})

describe('SourceSheet', () => {
  it('shows the bank that feeds the account, nothing to save yet', () => {
    sheet()
    expect(choice(/Banque reliée/)).toBeChecked()
    expect(choice(/Banque reliée/)).toHaveTextContent('Banque Démo')
    expect(save()).toBeDisabled()
  })

  it('goes back to files: the feed ends, everything is kept', async () => {
    const { user, onClose } = sheet()
    await user.click(choice(/Fichier/))
    expect(screen.getByText('Tout est gardé')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api.bankConnectionsControllerFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'bank-1', connectedAccountId: 'opened-1' },
        body: { accountId: null },
      }),
    )
    expect(api.accountsControllerUpdate).not.toHaveBeenCalled()
  })

  it('feeds a file account from a free account of the bank', async () => {
    const { user } = sheet({ source: { kind: 'file' }, feeds: [feed] })
    await user.click(choice(/Banque reliée/))
    await user.click(save())
    await waitFor(() =>
      expect(api.bankConnectionsControllerFeed).toHaveBeenCalledWith(
        expect.objectContaining({ body: { accountId: 'account-1' } }),
      ),
    )
  })

  it('never offers a bank without a provider', () => {
    sheet({ source: { kind: 'file' }, available: false })
    expect(screen.queryByRole('radio', { name: /Banque/ })).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
  })

  it('refuses the balance alone to an account with statements', () => {
    sheet({ source: { kind: 'file' } })
    expect(choice(/Solde seul/)).toBeDisabled()
    expect(choice(/Solde seul/)).toHaveTextContent('Déjà des opérations')
  })

  it('turns an account without statements to its balance alone', async () => {
    const { user } = sheet({ source: { kind: 'file' }, statements: 0 })
    await user.click(choice(/Solde seul/))
    await user.click(save())
    await waitFor(() =>
      expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'account-1' },
          body: { balanceOnly: true },
        }),
      ),
    )
  })

  it('says the server’s refusal and stays open', async () => {
    api.accountsControllerUpdate.mockResolvedValue(fail(409))
    const { user, onClose } = sheet({ source: { kind: 'file' }, statements: 0 })
    await user.click(choice(/Solde seul/))
    await user.click(save())
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Ce compte a déjà des opérations.',
      ),
    )
    expect(onClose).not.toHaveBeenCalled()
  })

  it('offers to renew a consent that is over', () => {
    sheet({ source: { ...linked, renew: true } })
    expect(choice(/Banque reliée/)).toHaveTextContent('À renouveler')
    expect(save('Renouveler')).toBeEnabled()
  })

  it('goes and connects a bank when none could feed the account', async () => {
    const { user, onLinkBank } = sheet({ source: { kind: 'file' } })
    await user.click(choice(/Banque reliée/))
    await user.click(save('Relier ma banque'))
    expect(onLinkBank).toHaveBeenCalled()
    expect(api.bankConnectionsControllerFeed).not.toHaveBeenCalled()
  })
})
