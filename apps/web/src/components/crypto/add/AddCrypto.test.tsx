import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UserEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountDto,
  CryptoImportDto,
  ValuedHoldingDto,
} from '#/api/types.gen'
import { AddCrypto } from './AddCrypto'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  accountsControllerCreate: vi.fn(),
  accountCryptoImportsControllerPreview: vi.fn(),
  cryptoImportsControllerCommit: vi.fn(),
  cryptoImportsControllerRemove: vi.fn(),
  accountHoldingsControllerCreate: vi.fn(),
  accountHoldingsControllerList: vi.fn(),
  accountHoldingsControllerSync: vi.fn(),
  accountWalletKeysControllerCreate: vi.fn(),
  assetPriceControllerPrice: vi.fn(),
  cryptoControllerPortfolio: vi.fn(),
  cryptoControllerSearch: vi.fn(),
  cryptoControllerSetPrice: vi.fn(),
  cryptoControllerSettings: vi.fn(),
}))
vi.mock('#/api', () => api)

/** Public test vector only (EIP-55's example). */
const ADDRESS = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
/** BIP39's public test phrase: never anyone's. */
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

const NEW_ID = 'a0000000-0000-4000-8000-000000000021'
const IMPORT_ID = 'i0000000-0000-4000-8000-000000000021'

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const refused = (status: number, message: string) =>
  Promise.resolve({
    error: { message },
    response: new Response(null, { status }),
  })

const account = (body: Partial<AccountDto>) => ({
  id: NEW_ID,
  name: 'Kraken',
  type: 'crypto',
  institution: null,
  archivedAt: null,
  cryptoSource: 'manual',
  cryptoProvider: null,
  ...body,
})

/** Synthetic data only. */
const preview = (accountId: string): Partial<CryptoImportDto> => ({
  id: IMPORT_ID,
  accountId,
  format: 'kraken_csv',
  status: 'pending',
  periodStart: '2026-01-01T10:00:00.000Z',
  periodEnd: '2026-11-01T10:00:00.000Z',
  counts: { rows: 12, new: 12, duplicates: 0, issues: 0, inserted: 0 },
  issues: [],
  unknownOperations: [],
  unmappedTickers: [],
  holdings: [
    {
      tickers: ['BTC'],
      assetId: 'bitcoin',
      symbol: 'BTC',
      name: 'Bitcoin',
      quantity: '0.0225',
      investedCents: 120_000,
      status: 'ok',
    },
  ],
  rows: [],
})

const line = (body: Partial<ValuedHoldingDto>) => ({
  id: 'h-1',
  accountId: NEW_ID,
  assetId: 'solana',
  symbol: 'SOL',
  name: 'Solana',
  quantity: '12.5',
  priceEur: '150',
  valueCents: 187_500,
  origin: 'manual',
  location: '',
  investedCents: null,
  note: null,
  ...body,
})

const holdings = (lines: object[]) => ({
  holdings: lines,
  totals: { valueCents: lines.length * 187_500 },
  sync: null,
})

function renderAdd(accounts: object[] = []) {
  api.accountsControllerList.mockImplementation(() => ok(accounts))
  const onDone = vi.fn()
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <AddCrypto onDone={onDone} />
    </QueryClientProvider>,
  )
  return { onDone, user: userEvent.setup({ applyAccept: false }) }
}

const key = (name: string | RegExp) => screen.getByRole('button', { name })
const title = (name: string | RegExp) => screen.findByRole('heading', { name })
/** « Une plateforme » or « Un wallet », then one of its list. */
async function pick(user: UserEvent, way: string, place: string | RegExp) {
  await user.click(await screen.findByRole('button', { name: way }))
  await user.click(key(place))
}
const file = (name = 'kraken.csv') =>
  new File(['txid\n'], name, { type: name.endsWith('.csv') ? 'text/csv' : '' })

describe('AddCrypto (#1954)', () => {
  beforeEach(() => {
    for (const fn of Object.values(api)) fn.mockReset()
    api.accountsControllerCreate.mockImplementation(
      ({ body }: { body: Partial<AccountDto> }) => ok(account(body), 201),
    )
    api.accountCryptoImportsControllerPreview.mockImplementation(
      ({ path }: { path: { id: string } }) => ok(preview(path.id), 201),
    )
    api.cryptoImportsControllerCommit.mockImplementation(() =>
      ok({ ...preview(NEW_ID), status: 'committed' }),
    )
    api.cryptoImportsControllerRemove.mockImplementation(() => ok(null, 204))
    api.accountHoldingsControllerList.mockImplementation(() => ok(holdings([])))
    api.accountHoldingsControllerCreate.mockImplementation(() => {
      api.accountHoldingsControllerList.mockImplementation(() =>
        ok(holdings([line({})])),
      )
      return ok(line({}), 201)
    })
    api.assetPriceControllerPrice.mockImplementation(
      ({ path }: { path: { assetId: string } }) =>
        ok({ assetId: path.assetId, priceEur: '150' }),
    )
    api.cryptoControllerSettings.mockImplementation(() =>
      ok({ priceApiEnabled: true, walletSyncEnabled: false }),
    )
    api.cryptoControllerPortfolio.mockImplementation(() =>
      ok({
        accounts: [
          {
            accountId: NEW_ID,
            name: 'Kraken',
            institution: 'Kraken',
            source: 'exchange',
            valueCents: 187_500,
            holdingCount: 1,
          },
        ],
        assets: [],
        totals: { valueCents: 187_500 },
      }),
    )
  })

  it('finds a platform by its name, or takes the name as typed', async () => {
    const { user } = renderAdd()
    await title('Elles sont où ?')
    await user.click(key('Une plateforme'))
    await title(/^Ta plateforme/)
    expect(key(/^Bitvavo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Ledger/ })).toBeNull()
    const search = screen.getByLabelText('Rechercher une plateforme')
    // A wallet looked for here is found all the same.
    await user.type(search, 'ledg')
    expect(key(/^Ledger/)).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'Ma boîte')
    await user.click(key(/^Ajouter «\sMa boîte\s»$/))
    // Nothing to read there: its coins are typed.
    await title('Tu as quoi ?')
    expect(screen.getByText('Ma boîte')).toBeInTheDocument()
  })

  it('follows a wallet the list has not by its address (#1954)', async () => {
    const { user } = renderAdd()
    await pick(user, 'Un wallet', 'Autre wallet')
    await user.click(key('Bitcoin'))
    expect(screen.getByLabelText(/^Ton adresse/)).toBeInTheDocument()
  })

  it('reads a platform’s file, and writes nothing before « Ajouter »', async () => {
    const { user, onDone } = renderAdd()
    await pick(user, 'Une plateforme', /^Kraken/)
    await user.upload(screen.getByLabelText('Relevé à déposer'), file())
    await title('Capi a lu')
    expect(screen.getByText(/^12 opérations/)).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Kraken',
          type: 'crypto',
          institution: 'Kraken',
          cryptoSource: 'exchange',
          cryptoProvider: 'kraken',
        },
      }),
    )
    expect(api.cryptoImportsControllerCommit).not.toHaveBeenCalled()

    await user.click(key('Ajouter'))
    await screen.findByRole('list', { name: 'Tes cryptos' })
    await user.click(key('Terminé'))
    expect(onDone).toHaveBeenCalledOnce()
    // What is there, then another one, as many times as one has some.
    const there = within(
      await screen.findByRole('list', { name: 'Tes cryptos' }),
    )
    expect(there.getByText('Kraken')).toBeInTheDocument()
    expect(there.getByText('1 crypto')).toBeInTheDocument()
    await user.click(there.getByRole('button', { name: 'Ajouter autre chose' }))
    await pick(user, 'Un wallet', /^Ledger/)
    await title('Ledger')
  })

  it('drops a file nobody confirmed, and sends the next to the same account', async () => {
    const { user } = renderAdd()
    await pick(user, 'Une plateforme', /^Kraken/)
    await user.upload(screen.getByLabelText('Relevé à déposer'), file())
    await title('Capi a lu')
    await user.click(key('Retour'))
    expect(api.cryptoImportsControllerRemove).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: IMPORT_ID } }),
    )
    await user.upload(screen.getByLabelText('Relevé à déposer'), file())
    await title('Capi a lu')
    expect(api.accountsControllerCreate).toHaveBeenCalledOnce()
  })

  it('adds a file to the account a platform already has', async () => {
    const { user } = renderAdd([
      account({
        id: 'binance-1',
        name: 'Mon Binance',
        cryptoSource: 'exchange',
        cryptoProvider: 'binance',
      }),
    ])
    await pick(user, 'Une plateforme', /^Binance/)
    await screen.findByText('J’ai déjà mon fichier')
    await user.upload(screen.getByLabelText('Relevé à déposer'), file())
    await title('Capi a lu')
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()
    expect(api.accountCryptoImportsControllerPreview).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: 'binance-1' } }),
    )
  })

  it('says what is wrong with a file', async () => {
    const { user } = renderAdd()
    await pick(user, 'Une plateforme', /^Kraken/)
    await user.upload(
      screen.getByLabelText('Relevé à déposer'),
      file('releve.pdf'),
    )
    expect(screen.getByText('Il faut le fichier .csv')).toBeInTheDocument()
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()

    api.accountCryptoImportsControllerPreview.mockImplementation(() =>
      refused(400, 'This is a Coinbase export; the account is not'),
    )
    await user.upload(screen.getByLabelText('Relevé à déposer'), file())
    expect(
      await screen.findByText(/C’est un export Coinbase/),
    ).toBeInTheDocument()
  })

  it('follows a wallet by its public address, never by its secret phrase', async () => {
    const { user } = renderAdd()
    await pick(user, 'Un wallet', /^MetaMask/)
    await user.click(key('Ethereum'))
    while (screen.queryByRole('button', { name: 'Suivant' }))
      await user.click(key('Suivant'))
    const field = screen.getByLabelText(/^Ton adresse/)
    await user.click(field)
    await user.paste(PHRASE)
    expect(screen.getByText(/C’est secret/)).toBeInTheDocument()
    expect(key('Continuer')).toBeDisabled()
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()

    await user.clear(field)
    await user.paste(ADDRESS)
    await user.click(key('Continuer'))
    await title('Capi a lu')
    const [{ body }] = api.accountsControllerCreate.mock.calls[0] as [
      { body: Record<string, unknown> },
    ]
    expect(body).toMatchObject({
      name: 'MetaMask',
      institution: 'MetaMask',
      cryptoSource: 'wallet',
      walletKeys: [{ publicKey: ADDRESS }],
    })
    // This server reads no wallet: said, and nothing asked.
    expect(screen.getByText(/^Adresse gardée/)).toBeInTheDocument()
    expect(api.accountHoldingsControllerSync).not.toHaveBeenCalled()
  })

  it('types several coins, one after the other, in one account', async () => {
    const { user } = renderAdd()
    await user.click(
      await screen.findByRole('button', { name: 'Taper mes cryptos' }),
    )
    await user.click(key(/^Solana/))
    const quantity = screen.getByLabelText('Quantité, Solana')
    expect(key('Ajouter')).toBeDisabled()
    await user.type(quantity, '12,5')
    expect(await screen.findByText(/1.875,00/)).toBeInTheDocument()
    await user.click(key('Ajouter'))
    await waitFor(() =>
      expect(api.accountHoldingsControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: NEW_ID },
          body: expect.objectContaining({
            assetId: 'solana',
            quantity: '12.5',
          }),
        }),
      ),
    )
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Crypto',
          type: 'crypto',
          institution: null,
          cryptoSource: 'manual',
        },
      }),
    )
    // Back on the list, the first one there: the next goes beside it.
    const search = await screen.findByPlaceholderText('En ajouter une autre')
    await user.type(search, 'bit')
    await user.click(await screen.findByRole('button', { name: /^Bitcoin/ }))
    await user.type(screen.getByLabelText('Quantité, Bitcoin'), '1')
    await user.click(key('Ajouter'))
    await waitFor(() =>
      expect(api.accountHoldingsControllerCreate).toHaveBeenCalledTimes(2),
    )
    expect(api.accountsControllerCreate).toHaveBeenCalledOnce()
  })

  it('asks a coin’s price only when none is known', async () => {
    api.assetPriceControllerPrice.mockImplementation(() =>
      ok({ assetId: 'solana', priceEur: null }),
    )
    api.cryptoControllerSetPrice.mockImplementation(() => ok({}))
    const { user } = renderAdd()
    await user.click(
      await screen.findByRole('button', { name: 'Taper mes cryptos' }),
    )
    await user.click(key(/^Solana/))
    await user.type(screen.getByLabelText('Quantité, Solana'), '2')
    await user.type(await screen.findByLabelText('Prix d’un SOL'), '100')
    await user.click(key('Ajouter'))
    await waitFor(() =>
      expect(api.cryptoControllerSetPrice).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { assetId: 'solana' },
          body: { priceEur: '100' },
        }),
      ),
    )
  })
})
