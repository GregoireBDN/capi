import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@capi/ui'
import { FeedbackTab } from './FeedbackTab'

const api = vi.hoisted(() => ({ feedbackControllerSend: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ user: null }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))
const page = vi.hoisted(() => ({ pagePicture: vi.fn() }))
vi.mock('#/lib/page-picture', () => ({ ...page, whatIsShown: vi.fn() }))
const strokes = vi.hoisted(() => ({
  drawCovered: vi.fn(),
  coveredJpeg: vi.fn(() => 'data:image/jpeg;base64,AAAA'),
}))
vi.mock('./picture-strokes', () => strokes)

/** The picture is drawn once the drop has stretched. */
const DRAWN = { timeout: 5000 }
const TESTER = { testerSince: '2026-12-29T09:00:00.000Z' }

const withQueryClient = (children: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
)

async function openPage() {
  render(
    withQueryClient(
      <div data-app-shell>
        <FeedbackTab user={TESTER} />
      </div>,
    ),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Faire un retour' }))
  await screen.findByRole('dialog', { name: 'Un retour' }, DRAWN)
}
const words = (text: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Racontez-moi' }), {
    target: { value: text },
  })
const sendKey = () => screen.getByRole('button', { name: 'Envoyer' })
const sent = () =>
  api.feedbackControllerSend.mock.calls[0]?.[0] as {
    body: Record<string, unknown>
  }

const closed = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  page.pagePicture.mockImplementation(() =>
    Promise.resolve(document.createElement('canvas')),
  )
  api.feedbackControllerSend.mockResolvedValue({ data: undefined })
})

describe('FeedbackTab (#1686, #1845)', () => {
  it('is not there for someone who is not a tester', () => {
    const { container } = render(
      withQueryClient(<FeedbackTab user={{ testerSince: null }} />),
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('stretches by itself the first time only', async () => {
    const label = () => document.querySelector<HTMLElement>('[data-part=label]')
    const show = () =>
      render(withQueryClient(<FeedbackTab user={TESTER} />)).unmount
    const leave = show()
    expect(label()).toHaveStyle({ opacity: '0' })
    await waitFor(() => expect(label()).toHaveStyle({ opacity: '1' }), DRAWN)
    leave()
    expect(localStorage.getItem('capi.feedback-tab-seen')).toBe('1')
  })

  it('follows the finger, then opens or goes back when let go', async () => {
    render(withQueryClient(<FeedbackTab user={TESTER} />))
    const tab = screen.getByRole('button', { name: 'Faire un retour' })
    tab.setPointerCapture = vi.fn()
    const finger = { pointerId: 1, pointerType: 'touch', isPrimary: true }
    const pull = (to: number) => {
      fireEvent.pointerDown(tab, { ...finger, clientX: 380 })
      for (const clientX of [370, to, to])
        fireEvent.pointerMove(tab, { ...finger, clientX })
      const path = document.querySelector('[data-over-panels] path')
      const drawn = path?.getAttribute('d')
      fireEvent.pointerUp(tab, { ...finger, clientX: to })
      return drawn
    }
    const near = pull(355)
    const far = pull(250)
    expect(near).not.toBe(far)
    await screen.findByRole('dialog', { name: 'Un retour' }, DRAWN)
  })

  it('leaves the panel it speaks of open, with what was typed', async () => {
    render(
      withQueryClient(
        <>
          <Sheet open onOpenChange={closed}>
            <SheetContent>
              <SheetTitle>Une dépense</SheetTitle>
              <input aria-label="Nom" defaultValue="Pain" />
            </SheetContent>
          </Sheet>
          <FeedbackTab user={TESTER} />
        </>,
      ),
    )
    // Still there for a screen reader, and for the finger.
    await userEvent.click(
      screen.getByRole('button', { name: 'Faire un retour' }),
    )
    await screen.findByRole('dialog', { name: 'Un retour' }, DRAWN)
    expect(closed).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(
      await screen.findByRole('dialog', { name: 'Une dépense' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Nom')).toHaveValue('Pain')
    expect(closed).not.toHaveBeenCalled()
  })

  it('asks before leaving a few words behind', async () => {
    await openPage()
    words('Un mot')
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    expect(screen.getByRole('textbox')).toHaveValue('Un mot')
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner' }))
    await waitFor(() =>
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument(),
    )
  })

  it('is left by a finger that pulls it, not by a small move', async () => {
    const pull = async (by: number) => {
      const on = screen.getByRole('dialog')
      const at = (clientX: number) => ({
        touches: [{ identifier: 1, clientX, clientY: 400 }],
        changedTouches: [{ identifier: 1, clientX, clientY: 400 }],
      })
      fireEvent.touchStart(on, at(100))
      fireEvent.touchMove(on, at(112))
      fireEvent.touchMove(on, at(112 + by))
      const grown = document.querySelectorAll('[data-feedback-shot]').length
      // Standing still: not thrown.
      await new Promise((done) => setTimeout(done, 100))
      fireEvent.touchEnd(on, { ...at(112 + by), touches: [] })
      return grown
    }
    await openPage()
    // The page's own picture, and the one that grows.
    expect(await pull(40)).toBe(2)
    const shots = () => document.querySelectorAll('[data-feedback-shot]')
    await waitFor(() => expect(shots()).toHaveLength(1))
    words('Un mot')
    await pull(200)
    fireEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    expect(screen.getByRole('textbox')).toHaveValue('Un mot')
    words('')
    await pull(200)
    await waitFor(() =>
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument(),
    )
  })

  it('opens without its picture when that takes too long', async () => {
    page.pagePicture.mockReturnValue(new Promise(() => undefined))
    await openPage()
    words('Un mot')
    expect(sendKey()).toBeDisabled()
  })

  it('sends the kind, the words and the covered picture', async () => {
    await openPage()
    await screen.findByRole(
      'button',
      { name: 'Cacher une partie de l’image' },
      DRAWN,
    )
    expect(sendKey()).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Pas clair' }))
    words('  Je ne trouve pas mon budget  ')
    fireEvent.click(sendKey())
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Merci, c’est envoyé'),
    )
    expect(sent().body).toMatchObject({
      kind: 'lost',
      text: 'Je ne trouve pas mon budget',
      picture: 'data:image/jpeg;base64,AAAA',
      platform: 'web_computer',
    })
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('sends the words alone when the page can’t be drawn', async () => {
    page.pagePicture.mockRejectedValue(new Error('no canvas'))
    await openPage()
    await screen.findByText('Sans image', undefined, DRAWN)
    words('La page reste blanche')
    fireEvent.click(sendKey())
    await waitFor(() => expect(api.feedbackControllerSend).toHaveBeenCalled())
    expect(sent().body.picture).toBeUndefined()
    expect(strokes.coveredJpeg).not.toHaveBeenCalled()
  })

  it('covers more of the picture, then comes back to the words', async () => {
    await openPage()
    words('Un mot')
    fireEvent.click(
      await screen.findByRole(
        'button',
        {
          name: 'Cacher une partie de l’image',
        },
        DRAWN,
      ),
    )
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    const picture = screen.getByRole('img')
    picture.setPointerCapture = vi.fn()
    fireEvent.pointerDown(picture, { clientX: 1, clientY: 1 })
    fireEvent.pointerUp(picture)
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'C’est bon' }))
    expect(screen.getByRole('textbox')).toHaveValue('Un mot')
  })
})
