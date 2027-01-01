import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { KeyIcon, PencilIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_SCROLL_ID } from './app-scroll'
import { DefaultPageBack } from './PageBack'
import { PageEndSlot } from './PageEndActions'
import { PageHeader } from './PageHeader'
import { useTrailingUnder } from './trailing-fit'
import {
  PageActionsSlotProvider,
  useRegisterPageAction,
  useSetPageKeySlot,
} from './page-actions'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    ...props
  }: {
    to: string
    children: ReactNode
    params?: unknown
    search?: unknown
  }) => {
    const { params: _params, search: _search, ...rest } = props
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    )
  },
}))

/** Emulates a phone (below md) for `useIsMobile`, or a wide screen. */
function emulatePhone(phone = true) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

/** The authenticated shell's header slots, as `AppHeader` registers them. */
function TopBarSlot() {
  const setSlot = useSetPageKeySlot()
  return (
    <header aria-label="En-tête">
      <div data-testid="top-bar-actions" ref={setSlot} />
    </header>
  )
}

function renderInShell(children: ReactNode) {
  return render(shell(children))
}

function shell(children: ReactNode) {
  return (
    <PageActionsSlotProvider>
      <TopBarSlot />
      <main>
        {children}
        <PageEndSlot />
      </main>
    </PageActionsSlotProvider>
  )
}

const topBar = () => screen.getByTestId('top-bar-actions')
const end = () => document.querySelector<HTMLElement>('[data-page-end]')!
const page = () => screen.getByRole('main')

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PageHeader', () => {
  it('shows the title as the page heading and the description below', () => {
    render(<PageHeader title="Dépenses" description="Où part votre argent." />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Dépenses' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Où part votre argent.')).toBeInTheDocument()
  })

  it('puts its rare actions at the page’s end, after those of its sections (#1541)', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn()
    const onAddKey = vi.fn()
    function Keys({ show }: { show: boolean }) {
      useRegisterPageAction(
        show
          ? { label: 'Ajouter une clé', icon: <KeyIcon />, onSelect: onAddKey }
          : null,
      )
      return null
    }
    const pageWith = (show: boolean) => (
      <>
        <PageHeader
          title="Wallet"
          actions={[
            { label: 'Modifier', icon: <PencilIcon />, onSelect: onEdit },
          ]}
        />
        <Keys show={show} />
      </>
    )
    const view = renderInShell(pageWith(true))

    const names = () =>
      within(end())
        .getAllByRole('button')
        .map((button) => button.textContent)
    expect(names()).toEqual(['Ajouter une clé', 'Modifier'])
    await user.click(screen.getByRole('button', { name: 'Modifier' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter une clé' }))
    expect(onEdit).toHaveBeenCalledOnce()
    expect(onAddKey).toHaveBeenCalledOnce()
    // Neither in the app's header nor beside the title.
    expect(topBar()).toBeEmptyDOMElement()
    expect(
      within(screen.getByRole('heading').closest('header')!).queryByRole(
        'button',
      ),
    ).toBeNull()

    // A section that leaves takes its action with it.
    view.rerender(shell(pageWith(false)))
    await vi.waitFor(() => expect(names()).toEqual(['Modifier']))
  })

  it('adds with a round « + » at the end of its title’s line (#1541)', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    renderInShell(
      <PageHeader
        title="Abonnements"
        main={{ label: 'Ajouter un abonnement', onSelect: onAdd }}
      />,
    )
    const key = screen.getByRole('button', { name: 'Ajouter un abonnement' })
    expect(key.closest('[data-head-line]')).toContainElement(
      screen.getByRole('heading', { name: 'Abonnements' }),
    )
    // Never cut: a tooltip says what the « + » adds.
    expect(key).toHaveAttribute('title', 'Ajouter un abonnement')
    await user.click(key)
    expect(onAdd).toHaveBeenCalledOnce()
    expect(end()).toBeEmptyDOMElement()
  })

  it('shows nothing at the end of a page without rare actions', () => {
    renderInShell(<PageHeader title="Tableau de bord" />)

    expect(end()).toBeEmptyDOMElement()
  })

  it('keeps the actions under the title outside the shell', () => {
    render(
      <PageHeader
        title="Opérations"
        actions={[
          { label: 'Modifier', icon: <PencilIcon />, onSelect: vi.fn() },
        ]}
      />,
    )

    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument()
  })

  it('puts the way back above the title, never in the header (#957)', () => {
    const back = { label: 'Épargne', to: '/savings' } as const
    for (const phone of [false, true]) {
      emulatePhone(phone)
      const { unmount } = renderInShell(
        <PageHeader title="Compte courant" back={back} />,
      )
      // The header holds no page content (#932).
      expect(
        within(screen.getByRole('banner', { name: 'En-tête' })).queryByRole(
          'link',
        ),
      ).toBeNull()
      const link = within(page()).getByRole('link', {
        name: 'Retour à Épargne',
      })
      expect(link).toHaveAttribute('href', '/savings')
      // Once, before the title; the title on one line, cut with … (#957).
      expect(within(page()).getAllByRole('link')).toHaveLength(1)
      expect(
        within(page()).getByRole('heading', { name: 'Compte courant' }),
      ).toHaveClass('truncate')
      expect(
        link.compareDocumentPosition(
          within(page()).getByRole('heading', { name: 'Compte courant' }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      unmount()
    }
  })

  it('takes the way back of its layout when it has none (#404)', () => {
    renderInShell(
      <DefaultPageBack back={{ label: 'Réglages', to: '/settings' }}>
        <PageHeader title="Sécurité" />
      </DefaultPageBack>,
    )
    expect(
      within(page()).getByRole('link', { name: 'Retour à Réglages' }),
    ).toHaveAttribute('href', '/settings')
  })

  it('keeps the way back in the page outside the shell', () => {
    render(
      <PageHeader
        title="Compte courant"
        back={{ label: 'Épargne', to: '/savings' }}
      />,
    )
    const link = screen.getByRole('link', { name: 'Retour à Épargne' })
    expect(link).toHaveAttribute('href', '/savings')
    // Before the title.
    expect(
      link.compareDocumentPosition(
        screen.getByRole('heading', { name: 'Compte courant' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })
})

describe('PageHeader trailing keys (#1206)', () => {
  /** Lays the header out: the title wants `title` px, its column has `room`. */
  function layout(title: number, room: number) {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      function (this: HTMLElement) {
        if (this.closest('[aria-hidden]') && this.tagName === 'SPAN')
          return title
        if (this.dataset['testid'] === 'keys') return 80
        return 0
      },
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room)
  }

  function Keys() {
    const under = useTrailingUnder()
    return <div data-testid="keys" data-under={under} />
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the keys at the end of the title’s row when both fit', () => {
    layout(120, 200)
    render(<PageHeader title="Reste" description="Mois" trailing={<Keys />} />)
    const keys = screen.getByTestId('keys')
    expect(keys.dataset['under']).toBe('false')
    expect(keys.closest('p, h1')).toBeNull()
  })

  it('puts them under the title, small, when the title needs the row', () => {
    layout(260, 200)
    render(
      <PageHeader
        title="Au quotidien"
        description="Mois"
        trailing={<Keys />}
      />,
    )
    const keys = screen.getByTestId('keys')
    expect(keys.dataset['under']).toBe('true')
    // Beside the month, under the title.
    expect(keys.parentElement).toBe(
      screen.getByText('Mois').closest('p')?.parentElement,
    )
  })
})

describe('PageHeader groups', () => {
  const page = (shown: string) => (
    <div id={APP_SCROLL_ID}>
      <PageHeader
        title="Catégories"
        group={{ shown, tabs: <p>Onglets</p>, end: <p>Ajouter</p> }}
      />
    </div>
  )

  it('starts another group at its top, only once folded', () => {
    const { container, rerender } = render(page('expense'))
    const scrollTo = vi.fn()
    const scroller = container.querySelector(`#${APP_SCROLL_ID}`)!
    scroller.scrollTo = scrollTo
    const header = container.querySelector<HTMLElement>('[data-page-header]')!
    expect(header).toContainElement(screen.getByText('Onglets'))
    expect(header).toContainElement(screen.getByText('Ajouter'))

    rerender(page('income'))
    expect(scrollTo).not.toHaveBeenCalled()

    header.dataset['folded'] = 'done'
    vi.spyOn(header, 'offsetHeight', 'get').mockReturnValue(134)
    const bar = header.firstElementChild as HTMLElement
    vi.spyOn(bar, 'offsetHeight', 'get').mockReturnValue(112)
    vi.spyOn(bar, 'offsetTop', 'get').mockReturnValue(-52)
    rerender(page('transfer'))
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 74 })
  })
})
