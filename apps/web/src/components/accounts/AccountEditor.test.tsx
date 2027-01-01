import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, CreateAccountDto } from '#/api/types.gen'
import { AccountEditor, NewAccountButton } from './AccountEditor'

const api = vi.hoisted(() => ({
  accountsControllerCreate: vi.fn(),
  accountsControllerDeletionPreview: vi.fn(),
  accountsControllerRemove: vi.fn(),
  accountsControllerUpdate: vi.fn(),
  authControllerLogin: vi.fn(),
  accountSnapshotsControllerUpsert: vi.fn(),
  accountSnapshotsControllerSetInvestedBase: vi.fn(),
  accountSnapshotsControllerClearInvestedBase: vi.fn(),
  cryptoControllerSettings: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
)
const navigate = vi.hoisted(() => vi.fn())

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))

// Radix RadioGroup (radio cards) measures itself; jsdom has no ResizeObserver.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** Synthetic data only. */
const NEW_ID = 'b0000000-0000-4000-8000-000000000001'

function account(overrides: Partial<AccountDto> = {}): AccountDto {
  return {
    id: NEW_ID,
    name: 'Compte test',
    type: 'checking',
    institution: 'Banque test',
    position: 0,
    archivedAt: null,
    balanceCents: null,
    balanceDate: null,
    cryptoSource: null,
    cryptoProvider: null,
    cryptoSyncedAt: null,
    investedBaseCents: null,
    investedBaseOn: null,
    openedOn: null,
    balanceOnly: false,
    expiresOn: null,
    createdAt: '2026-11-06T10:00:00.000Z',
    updatedAt: '2026-11-06T10:00:00.000Z',
    ...overrides,
  }
}

function ok<T>(data: T, status = 200) {
  return Promise.resolve({ data, response: new Response(null, { status }) })
}

function failure(status: number, message = 'Bad Request') {
  return Promise.resolve({
    error: { message },
    response: new Response(null, { status }),
  })
}

/** Public test vectors only (BIP32 test vector 1, EIP-55 example). */
const XPUB =
  'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8'
const XPRV =
  'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi'
const ADDRESS = '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'

function renderWithClient(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

/** Picks a type in the list a new account starts from (#1276). */
async function pickType(user: UserEvent, label: string) {
  await user.click(await screen.findByRole('button', { name: label }))
}

describe('AccountEditor', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-06T10:00:00Z'))
    for (const fn of [...Object.values(api), navigate]) fn.mockReset()
    for (const fn of [toast, toast.success, toast.warning, toast.error])
      fn.mockReset()
    api.accountsControllerCreate.mockImplementation(
      ({ body }: { body: CreateAccountDto }) =>
        ok(account({ ...body, institution: body.institution ?? null }), 201),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('leaves the invested amount to the account page (#360)', () => {
    renderWithClient(
      <AccountEditor
        open
        onOpenChange={vi.fn()}
        account={account({
          name: 'Ledger test',
          type: 'crypto',
          institution: 'Ledger',
          cryptoSource: 'wallet',
        })}
      />,
    )
    expect(
      screen.queryByRole('button', { name: /montant investi/ }),
    ).not.toBeInTheDocument()
  })

  it('creates a life insurance with its current value and opens its page', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountSnapshotsControllerUpsert.mockImplementation(() =>
      ok({ id: 's1', date: '2026-11-06', valueCents: 1, note: null }),
    )
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    // Every account type can be created.
    const everyday = await screen.findByRole('region', {
      name: 'Au quotidien',
    })
    const names = (group: HTMLElement) =>
      within(group)
        .getAllByRole('button')
        .map((tile) => tile.textContent)
    expect(names(everyday)).toEqual([
      'Compte courant',
      'Livret d’épargne',
      'Titres-restaurant',
      'Carte cadeau',
    ])
    expect(names(screen.getByRole('region', { name: 'Placements' }))).toEqual([
      'PEA',
      'Compte-titres',
      'Assurance vie',
      'Épargne salariale',
      'Crypto',
    ])
    await pickType(user, 'Assurance vie')
    // The suggested name follows the type while it hasn't been typed.
    expect(screen.getByLabelText('Nom')).toHaveValue('Assurance vie')
    await user.type(screen.getByLabelText('Établissement'), 'Courtier test')
    await user.type(screen.getByLabelText('Valeur'), '12 345,67')
    await user.type(screen.getByLabelText('Investi'), '10 000')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/accounts/$accountId',
        params: { accountId: NEW_ID },
        // Its back link: « Comptes », where the editor was opened (#324).
        search: expect.any(Function),
      }),
    )
    expect(navigate.mock.lastCall?.[0].search({ month: '2026-10' })).toEqual({
      from: 'accounts',
    })
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Assurance vie',
          type: 'life_insurance',
          institution: 'Courtier test',
        },
      }),
    )
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: NEW_ID, date: '2026-11-06' },
        body: {
          valueCents: 1_234_567,
          contributionsCents: 1_000_000,
          note: null,
        },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith('Compte créé · Assurance vie')
  })

  it.each([
    ['PEA', 'brokerage'],
    ['Compte-titres', 'securities'],
  ])(
    'creates a %s without a value: its titles make it (#1955)',
    async (label, type) => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderWithClient(<NewAccountButton />)

      await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
      await pickType(user, label)
      expect(screen.queryByLabelText('Valeur')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Investi')).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

      await waitFor(() => expect(navigate).toHaveBeenCalled())
      expect(api.accountsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ type }) }),
      )
      expect(api.accountSnapshotsControllerUpsert).not.toHaveBeenCalled()
    },
  )

  it('creates a meal-voucher card with its balance at the end of yesterday (#298)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountSnapshotsControllerUpsert.mockImplementation(() =>
      ok({ id: 's1', date: '2026-11-05', valueCents: 1, note: null }),
    )
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Titres-restaurant')
    expect(screen.getByLabelText('Nom')).toHaveValue('Titres-restaurant')
    expect(screen.queryByLabelText('Versements nets')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Solde aujourd’hui'), '45,60')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Titres-restaurant',
          type: 'meal_voucher',
          institution: null,
        },
      }),
    )
    // What is entered from today adds to it.
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: NEW_ID, date: '2026-11-05' },
        body: { valueCents: 4_560, contributionsCents: null, note: null },
      }),
    )
  })

  it('creates a gift card with its amount, required (#941)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Carte cadeau')
    expect(screen.getByLabelText('Nom')).toHaveValue('Carte cadeau')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Indiquez son montant')).toBeInTheDocument()
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Établissement'), 'Émetteur test')
    await user.type(screen.getByLabelText('Montant'), '200')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Carte cadeau',
          type: 'gift_card',
          institution: 'Émetteur test',
          balanceCents: 20_000,
          expiresOn: null,
        },
      }),
    )
    // Its credit is made by the API, no typed balance.
    expect(api.accountSnapshotsControllerUpsert).not.toHaveBeenCalled()
  })

  it('creates a « Solde seul » savings account with today’s balance (#775)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Livret d’épargne')
    expect(screen.getByText('Solde lu sur les relevés')).toBeInTheDocument()
    await user.click(
      screen.getByRole('switch', { name: 'Importer ses relevés' }),
    )
    await user.type(screen.getByLabelText('Solde aujourd’hui'), '4250')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Livret A',
          type: 'savings',
          institution: null,
          balanceOnly: true,
          balanceCents: 425_000,
        },
      }),
    )
    expect(api.accountSnapshotsControllerUpsert).not.toHaveBeenCalled()
  })

  it('creates a wallet crypto account from its public key', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Crypto')
    // Held on an exchange or in a wallet: no bank field, no value field.
    expect(screen.queryByLabelText('Établissement')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Valeur')).not.toBeInTheDocument()

    // Where the holdings come from must be chosen first.
    const sources = screen.getByRole('radiogroup', {
      name: 'D’où viennent les avoirs ?',
    })
    expect(
      within(sources)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual([
      expect.stringMatching(/^Plateforme d’échange/),
      expect.stringMatching(/^Wallet/),
      expect.stringMatching(/^Saisie manuelle/),
    ])
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(
      screen.getByText('Choisissez d’où viennent les avoirs'),
    ).toBeInTheDocument()

    await user.click(within(sources).getByRole('radio', { name: /^Wallet/ }))
    const wallets = screen.getByRole('radiogroup', { name: 'Wallet' })
    expect(
      within(wallets)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['Ledger', 'Trezor', 'MetaMask', 'Autre…'])
    await user.click(within(wallets).getByRole('radio', { name: 'Ledger' }))
    // The name follows the wallet until it is typed.
    expect(screen.getByLabelText('Nom')).toHaveValue('Ledger')

    // The public key is required…
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(
      screen.getByText('Collez la clé publique du wallet'),
    ).toBeInTheDocument()
    // …and a private key is flagged as soon as it is pasted.
    const key = screen.getByLabelText('Clé publique')
    await user.click(key)
    await user.paste(XPRV)
    expect(screen.getByText(/Clé privée/)).toBeInTheDocument()

    // An EVM address asks for its chains (Ethereum by default).
    await user.clear(key)
    await user.paste(ADDRESS)
    expect(screen.queryByText(/Clé privée/)).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Ethereum' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Arbitrum' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Ledger',
          type: 'crypto',
          institution: 'Ledger',
          cryptoSource: 'wallet',
          walletKeys: [
            {
              publicKey: ADDRESS,
              chains: ['ethereum', 'arbitrum'],
              label: null,
            },
          ],
        },
      }),
    )
    expect(api.accountSnapshotsControllerUpsert).not.toHaveBeenCalled()
  })

  it('shows a key refused by the API on the key field', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountsControllerCreate.mockImplementation(() =>
      failure(400, 'The key checksum is wrong: check it for a typo.'),
    )
    renderWithClient(<NewAccountButton defaultType="crypto" />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.click(await screen.findByRole('radio', { name: /^Wallet/ }))
    await user.click(screen.getByRole('radio', { name: 'Trezor' }))
    await user.click(screen.getByLabelText('Clé publique'))
    await user.paste(XPUB)
    // A Bitcoin key is read on Bitcoin only: no chain to choose.
    // An xpub asks for its address type, Native SegWit by default (#248).
    expect(
      screen.getByRole('radio', { name: /^Native SegWit \(bc1q…\)/ }),
    ).toBeChecked()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    // Under the key field (toasts are mocked here).
    expect(await screen.findByText(/mal recopiée/)).toBeInTheDocument()
    expect(screen.getByLabelText('Clé publique')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          walletKeys: [
            {
              publicKey: XPUB,
              chains: ['bitcoin'],
              label: null,
              addressType: 'native_segwit',
            },
          ],
        }) as CreateAccountDto,
      }),
    )
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/mal recopiée/),
    )
    expect(navigate).not.toHaveBeenCalled()
  })

  it('removes a key from its card header and puts it back with « Annuler » (#249)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.cryptoControllerSettings.mockImplementation(() =>
      ok({ priceApiEnabled: true, walletSyncEnabled: false }),
    )
    renderWithClient(<NewAccountButton defaultType="crypto" />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.click(await screen.findByRole('radio', { name: /^Wallet/ }))
    await user.click(screen.getByRole('radio', { name: 'Ledger' }))

    // Sync off: a short notice in the owner's terms, details on demand.
    expect(
      await screen.findByText(/^Synchronisation désactivée sur ce serveur/),
    ).toBeInTheDocument()
    expect(screen.getByText('En savoir plus')).toBeInTheDocument()
    expect(screen.queryByText(/WALLET_SYNC_ENABLED/)).not.toBeInTheDocument()

    // A single empty key has nothing to remove.
    expect(
      screen.queryByRole('button', { name: /^Retirer la clé/ }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByLabelText('Clé publique'))
    await user.paste(ADDRESS)
    expect(
      screen.getByRole('button', { name: 'Retirer la clé' }),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Ajouter une autre clé' }),
    )
    await user.click(screen.getByLabelText('Clé publique 2'))
    await user.paste(XPUB)

    // The remove icon sits in each card's header; no confirmation.
    await user.click(screen.getByRole('button', { name: 'Retirer la clé 1' }))
    expect(screen.getByLabelText('Clé publique')).toHaveValue(XPUB)
    expect(screen.queryByLabelText('Clé publique 2')).not.toBeInTheDocument()

    // « Annuler » in the toast puts it back where it was.
    const [message, options] = toast.success.mock.calls.at(-1) as [
      string,
      { action: { label: string; onClick: () => void } },
    ]
    expect(message).toBe('Clé retirée')
    expect(options.action.label).toBe('Annuler')
    act(() => options.action.onClick())
    expect(screen.getByLabelText('Clé publique 1')).toHaveValue(ADDRESS)
    expect(screen.getByLabelText('Clé publique 2')).toHaveValue(XPUB)

    // Removing the only key empties it; « Annuler » brings it back.
    await user.click(screen.getByRole('button', { name: 'Retirer la clé 2' }))
    await user.click(screen.getByRole('button', { name: 'Retirer la clé' }))
    expect(screen.getByLabelText('Clé publique')).toHaveValue('')
    const [, last] = toast.success.mock.calls.at(-1) as [
      string,
      { action: { onClick: () => void } },
    ]
    act(() => last.action.onClick())
    expect(screen.getByLabelText('Clé publique')).toHaveValue(ADDRESS)
  })

  it('creates an exchange crypto account with its provider', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton defaultType="crypto" />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.click(
      await screen.findByRole('radio', { name: /^Plateforme d’échange/ }),
    )
    const platforms = screen.getByRole('radiogroup', { name: 'Plateforme' })
    await user.click(within(platforms).getByRole('radio', { name: 'Autre…' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText('Indiquez son nom')).toBeInTheDocument()

    await user.type(
      screen.getByLabelText('Nom de la plateforme'),
      'Plateforme test',
    )
    expect(screen.getByLabelText('Nom')).toHaveValue('Plateforme test')
    // No key for an exchange: its holdings come from its exports.
    expect(screen.queryByLabelText('Clé publique')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.accountsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            name: 'Plateforme test',
            type: 'crypto',
            institution: 'Plateforme test',
            cryptoSource: 'exchange',
            cryptoProvider: 'other',
          },
        }),
      ),
    )

    api.accountsControllerCreate.mockClear()
    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.click(
      await screen.findByRole('radio', { name: /^Plateforme d’échange/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Binance' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.accountsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            institution: 'Binance',
            cryptoSource: 'exchange',
            cryptoProvider: 'binance',
          }) as CreateAccountDto,
        }),
      ),
    )
  })

  it('creates a manual crypto account, its place optional', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton defaultType="crypto" />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.click(
      await screen.findByRole('radio', { name: /^Saisie manuelle/ }),
    )
    expect(screen.queryByRole('radiogroup', { name: 'Plateforme' })).toBeNull()
    expect(screen.getByLabelText('Nom')).toHaveValue('Crypto')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.accountsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            name: 'Crypto',
            type: 'crypto',
            institution: null,
            cryptoSource: 'manual',
          },
        }),
      ),
    )
  })

  it('keeps a typed name when the type changes, and validates the fields', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Compte courant')
    const name = screen.getByLabelText('Nom')
    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText('Indiquez un nom')).toBeInTheDocument()

    await user.type(name, 'Mon assurance')
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await pickType(user, 'Assurance vie')
    expect(screen.getByLabelText('Nom')).toHaveValue('Mon assurance')
    // Letters never reach the amount (#326).
    await user.type(screen.getByLabelText('Valeur'), 'abc')
    expect(screen.getByLabelText('Valeur')).toHaveValue('')
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()
  })

  it('still opens the new account when its value could not be saved', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountSnapshotsControllerUpsert.mockImplementation(() => failure(400))
    renderWithClient(<NewAccountButton defaultType="employee_savings" />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await user.type(await screen.findByLabelText('Valeur'), '500')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(toast.warning).toHaveBeenCalledWith(
      expect.stringContaining('Créé, mais pas sa valeur'),
    )
  })

  it('renames an account and archives it after confirmation', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountsControllerUpdate.mockImplementation(
      ({ body }: { body: { name?: string; archived?: boolean } }) =>
        ok(
          account({
            name: body.name ?? 'Compte test',
            archivedAt: body.archived ? '2026-11-06T10:00:00.000Z' : null,
          }),
        ),
    )
    const onOpenChange = vi.fn()
    renderWithClient(
      <AccountEditor open onOpenChange={onOpenChange} account={account()} />,
    )

    expect(
      screen.queryByRole('button', { name: 'PEA' }),
    ).not.toBeInTheDocument()
    const name = screen.getByLabelText('Nom')
    await user.clear(name)
    await user.type(name, 'Compte joint')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: NEW_ID },
          body: { name: 'Compte joint', institution: 'Banque test' },
        }),
      ),
    )

    // What it does is said before it is done.
    await user.click(screen.getByRole('button', { name: 'Archiver' }))
    expect(screen.getByText('Historique gardé')).toBeInTheDocument()
    expect(api.accountsControllerUpdate).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Archiver' }))
    await waitFor(() =>
      expect(api.accountsControllerUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ body: { archived: true } }),
      ),
    )
    expect(toast.success).toHaveBeenLastCalledWith(
      'Compte archivé · Compte test',
    )
  })

  it('restores an archived account at once', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountsControllerUpdate.mockImplementation(() => ok(account()))
    renderWithClient(
      <AccountEditor
        open
        onOpenChange={vi.fn()}
        account={account({ archivedAt: '2026-10-01T10:00:00.000Z' })}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Réactiver' }))
    await waitFor(() =>
      expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ body: { archived: false } }),
      ),
    )
  })

  it('sends « Solde seul » for a bank account only (#1276)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithClient(<NewAccountButton />)

    await user.click(screen.getByRole('button', { name: 'Nouveau compte' }))
    await pickType(user, 'Compte courant')
    await user.click(
      screen.getByRole('switch', { name: 'Importer ses relevés' }),
    )
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await pickType(user, 'PEA')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.accountsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { name: 'PEA', type: 'brokerage', institution: null },
        }),
      ),
    )
  })

  describe('deleting the account (#297)', () => {
    const PREVIEW = {
      transactions: 1234,
      imports: 12,
      snapshots: 30,
      cryptoHoldings: 0,
      walletKeys: 0,
      recurringItems: 1,
      rules: 0,
      closedMonths: 3,
    }

    beforeEach(() => {
      api.accountsControllerDeletionPreview.mockImplementation(() =>
        ok(PREVIEW),
      )
    })

    it('presents archiving first, then deletes once the name is typed', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      api.accountsControllerRemove.mockImplementation(() => ok(undefined, 204))
      const onOpenChange = vi.fn()
      renderWithClient(
        <AccountEditor open onOpenChange={onOpenChange} account={account()} />,
      )

      const archive = screen.getByRole('button', { name: 'Archiver' })
      const remove = screen.getByRole('button', { name: 'Supprimer le compte' })
      expect(
        archive.compareDocumentPosition(remove) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()

      await user.click(remove)
      expect(await screen.findByText('Opérations')).toBeInTheDocument()
      expect(
        within(screen.getByRole('list', { name: 'Supprimé avec le compte' }))
          .getAllByRole('listitem')
          .map((row) => row.textContent.replace(/\s/g, ' ')),
      ).toEqual([
        'Opérations1 234',
        'Imports12',
        'Soldes enregistrés30',
        'Abonnements1',
      ])
      expect(
        screen.getByText(/Les 3 mois clôturés gardent leurs chiffres/),
      ).toBeInTheDocument()

      const confirm = screen.getByRole('button', {
        name: 'Supprimer définitivement',
      })
      expect(confirm).toBeDisabled()
      await user.type(
        screen.getByLabelText('Tapez « Compte test » pour confirmer'),
        '  compte  TEST ',
      )
      expect(confirm).toBeEnabled()
      await user.click(confirm)

      await waitFor(() =>
        expect(api.accountsControllerRemove).toHaveBeenCalledWith(
          expect.objectContaining({ path: { id: NEW_ID } }),
        ),
      )
      expect(toast.success).toHaveBeenCalledWith(
        'Compte supprimé · Compte test',
      )
      await waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/accounts' }),
      )
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('says when the account holds nothing, and goes back to the editor', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      api.accountsControllerDeletionPreview.mockImplementation(() =>
        ok({
          ...PREVIEW,
          transactions: 0,
          imports: 0,
          snapshots: 0,
          recurringItems: 0,
          closedMonths: 0,
        }),
      )
      renderWithClient(
        <AccountEditor open onOpenChange={vi.fn()} account={account()} />,
      )
      await user.click(
        screen.getByRole('button', { name: 'Supprimer le compte' }),
      )
      expect(
        await screen.findByText('Aucune donnée dans ce compte'),
      ).toBeInTheDocument()
      expect(screen.queryByText(/mois clôturé/)).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Retour' }))
      expect(screen.getByLabelText('Nom')).toBeInTheDocument()
      expect(api.accountsControllerRemove).not.toHaveBeenCalled()
    })

    it('asks to sign in again when the session is not fresh', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      api.accountsControllerRemove
        .mockImplementationOnce(() =>
          failure(403, 'Recent authentication required'),
        )
        .mockImplementationOnce(() => ok(undefined, 204))
      api.authControllerLogin.mockImplementation(() => ok({}))
      renderWithClient(
        <AccountEditor open onOpenChange={vi.fn()} account={account()} />,
      )
      await user.click(
        screen.getByRole('button', { name: 'Supprimer le compte' }),
      )
      await screen.findByText('Opérations')
      await user.type(
        screen.getByLabelText('Tapez « Compte test » pour confirmer'),
        'Compte test{Enter}',
      )

      expect(
        await screen.findByText('Confirmez votre identité'),
      ).toBeInTheDocument()
      expect(toast.error).not.toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()
      await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-test')
      await user.click(screen.getByRole('button', { name: 'Confirmer' }))
      const sheet = await screen.findByRole('dialog', {
        name: 'Identité confirmée',
      })
      await user.click(
        within(sheet).getByRole('button', { name: 'Supprimer définitivement' }),
      )

      await waitFor(() =>
        expect(api.accountsControllerRemove).toHaveBeenCalledTimes(2),
      )
      await waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/accounts' }),
      )
    })
  })

  it('renames a crypto account but keeps its exchange or wallet', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    api.accountsControllerUpdate.mockImplementation(
      ({ body }: { body: { name?: string } }) =>
        ok(account({ type: 'crypto', name: body.name, institution: 'Ledger' })),
    )
    renderWithClient(
      <AccountEditor
        open
        onOpenChange={vi.fn()}
        account={account({
          type: 'crypto',
          name: 'Ledger',
          institution: 'Ledger',
          cryptoSource: 'wallet',
        })}
      />,
    )

    // Shown, not editable: another wallet is another account.
    expect(screen.getByText('Wallet · Ledger')).toBeInTheDocument()
    expect(screen.queryByLabelText('Établissement')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()

    const name = screen.getByLabelText('Nom')
    await user.clear(name)
    await user.type(name, 'Ledger perso')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ body: { name: 'Ledger perso' } }),
      ),
    )
  })
})
