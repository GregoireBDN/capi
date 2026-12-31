import { SHORTCUT_LINKS } from '@capi/shared/capture-setup'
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
  mobile: true,
  ways: [] as string[],
  move: vi.fn(() => Promise.resolve()),
  forget: vi.fn(() => Promise.resolve()),
  create: vi.fn((_body: object) => Promise.resolve({ token: 'jeton-test' })),
  copy: vi.fn((_text: string) => Promise.resolve()),
}))

vi.mock('#/lib/clipboard', () => ({ writeClipboard: api.copy }))

vi.mock('@capi/ui', async (original) => ({
  ...(await original<object>()),
  useIsMobile: () => api.mobile,
}))
vi.mock('#/components/access-tokens', () => ({
  accessTokensQuery: {
    queryKey: ['tokens'],
    queryFn: () => Promise.resolve([]),
  },
  accessTokenKeys: { all: ['tokens'] },
  accessTokenErrorMessage: () => 'Pas créé',
  createAccessToken: api.create,
}))
vi.mock('#/lib/reauth', () => ({
  needsReauth: (error: Error) => error.message === 'old',
}))
vi.mock('#/components/auth', () => ({
  ReauthForm: ({ onConfirmed }: { onConfirmed: () => void }) => (
    <button type="button" onClick={onConfirmed}>
      Confirmer
    </button>
  ),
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
  captureWaysQuery: {
    queryKey: ['ways'],
    queryFn: () => Promise.resolve(api.ways),
  },
  captureCardsQuery: {
    queryKey: ['cards'],
    queryFn: () =>
      Promise.resolve([{ id: 'c1', name: 'Visa test', accountId: 'a1' }]),
  },
  moveCard: api.move,
  forgetCard: api.forget,
  refreshAfterCapture: () => Promise.resolve(),
}))

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AutoCapturePage />
    </QueryClientProvider>,
  )
}

describe('AutoCapturePage (#1018, #1781)', () => {
  beforeEach(() => {
    api.mobile = true
    api.ways = []
    api.create.mockClear()
    api.copy.mockClear()
    api.move.mockClear()
    api.forget.mockClear()
  })

  it('counts the ways that work and ticks them', async () => {
    api.ways = ['apple_pay']
    setup()
    expect(
      await screen.findByRole('img', { name: '1 sur 3 activée' }),
    ).toBeInTheDocument()
    const pay = screen.getByRole('button', { name: /Quand je paie/ })
    expect(within(pay).getByRole('img', { name: 'Activé' })).toBeInTheDocument()
    const say = screen.getByRole('button', { name: /En le disant/ })
    expect(
      within(say).getByRole('img', { name: 'À faire' }),
    ).toBeInTheDocument()
    // Never the owner's rejected words.
    expect(document.body).not.toHaveTextContent(/clé|adresse/i)
  })

  it('walks the Apple Pay steps one a screen, in a panel on a phone', async () => {
    setup()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(
      await screen.findByRole('button', { name: /Quand je paie/ }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Quand je paie' })
    expect(
      within(dialog).getAllByRole('button', { name: /^Étape/ }),
    ).toHaveLength(4)
    expect(dialog).toHaveTextContent('Le raccourci Capi')
    expect(within(dialog).queryByRole('button', { name: 'Retour' })).toBeNull()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Déjà installé' }),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suivant' }))
    expect(dialog).toHaveTextContent('Exécuter immédiatement')
    // The iPhone's screen is drawn above the chips (#1806), under its app.
    expect(dialog).toHaveTextContent('Raccourcis')
    expect(dialog).toHaveTextContent('Exécuter après confirmation')
    expect(dialog).not.toHaveTextContent('Le raccourci Capi')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retour' }))
    expect(dialog).toHaveTextContent('Dans Automatisation, touche')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Étape 4' }))
    // The last step is a sentence to paste in « Décrire un raccourci ».
    expect(dialog).toHaveTextContent('Exécute le raccourci Capi')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copier' }))
    await waitFor(() =>
      expect(api.copy).toHaveBeenCalledWith(
        expect.stringContaining('le montant, le marchand'),
      ),
    )
    expect(within(dialog).queryByRole('button', { name: 'Suivant' })).toBeNull()
    expect(
      within(dialog).getByRole('link', { name: 'Ouvrir Raccourcis' }),
    ).toHaveAttribute('href', 'shortcuts://')
  })

  it('installs the shortcut in the same panel, « Retour » one back each time (#1821)', async () => {
    api.create.mockRejectedValueOnce(new Error('old'))
    setup()
    fireEvent.click(
      await screen.findByRole('button', { name: /Avec une photo/ }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Avec une photo' })
    const tap = (name: string) =>
      fireEvent.click(within(dialog).getByRole('button', { name }))
    tap('Commencer')
    expect(dialog).toHaveTextContent('Pour combien de temps')
    expect(within(dialog).queryByRole('button', { name: 'Suivant' })).toBeNull()
    tap('Retour')
    expect(
      within(dialog).getByRole('button', { name: 'Commencer' }),
    ).toBeVisible()
    tap('Commencer')
    fireEvent.click(within(dialog).getByRole('radio', { name: '90 jours' }))
    // An old sign-in is asked again here, never in a second panel.
    fireEvent.click(
      await within(dialog).findByRole('button', { name: 'Confirmer' }),
    )
    const install = await within(dialog).findByRole('link', {
      name: 'Installer',
    })
    expect(install).toHaveAttribute('href', SHORTCUT_LINKS.image)
    expect(api.create).toHaveBeenLastCalledWith({
      name: 'Téléphone',
      scope: 'capture',
      expiresInDays: 90,
    })
    // Installed, then linked with its code: nothing to copy, shown nowhere.
    fireEvent.click(install)
    expect(
      within(dialog).getByRole('link', { name: 'Relier' }),
    ).toHaveAttribute(
      'href',
      `shortcuts://run-shortcut?name=Capi-capture&input=text&text=${encodeURIComponent(
        `${window.location.origin}/api/capture/phone jeton-test`,
      )}`,
    )
    expect(dialog).not.toHaveTextContent('jeton-test')
    tap('Suivant')
    expect(dialog).toHaveTextContent('Une image')
    // Back on the first step: the code made is kept.
    tap('Retour')
    tap('Retour')
    expect(
      within(dialog).getByRole('link', { name: 'Installer' }),
    ).toBeVisible()
    expect(api.create).toHaveBeenCalledTimes(2)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('shows the steps in the page on a computer, never in a panel', async () => {
    api.mobile = false
    api.ways = ['apple_pay']
    setup()
    // The first way left to do, without a tap.
    const steps = await screen.findByRole('region', { name: 'En le disant' })
    expect(steps).toHaveTextContent('Le raccourci Capi')
    fireEvent.click(screen.getByRole('button', { name: /Avec une photo/ }))
    const photo = screen.getByRole('region', { name: 'Avec une photo' })
    fireEvent.click(within(photo).getByRole('button', { name: 'Étape 4' }))
    expect(photo).toHaveTextContent('À confirmer')
    // No « Ouvrir Raccourcis » on a computer: there is no such app.
    expect(screen.queryByRole('link', { name: 'Ouvrir Raccourcis' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('moves a card to another account a card draws on (#1287)', async () => {
    setup()
    const dialog = await openCard()
    // A savings account is no card's.
    expect(within(dialog).queryByRole('radio', { name: 'Livret' })).toBeNull()
    expect(within(dialog).getByRole('radio', { name: 'Courant' })).toBeChecked()
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Titres' }))
    // Nothing moves before « Enregistrer ».
    expect(api.move).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(api.move).toHaveBeenCalledWith('c1', 'a2'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes without a call when the account did not change', async () => {
    setup()
    const dialog = await openCard()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.move).not.toHaveBeenCalled()
  })

  it('forgets a card', async () => {
    setup()
    const dialog = await openCard()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Oublier la carte' }),
    )
    await waitFor(() => expect(api.forget).toHaveBeenCalledWith('c1'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

async function openCard() {
  fireEvent.click(await screen.findByRole('button', { name: /Visa test/ }))
  return screen.getByRole('dialog', { name: 'Visa test' })
}
