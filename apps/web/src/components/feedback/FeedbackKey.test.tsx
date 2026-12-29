import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { FeedbackKey } from './FeedbackKey'

const api = vi.hoisted(() => ({ feedbackControllerSend: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ user: null }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))
const page = vi.hoisted(() => ({ pagePicture: vi.fn() }))
vi.mock('#/lib/page-picture', () => page)
const strokes = vi.hoisted(() => ({
  drawCovered: vi.fn(),
  coveredJpeg: vi.fn(() => 'data:image/jpeg;base64,AAAA'),
}))
vi.mock('./picture-strokes', () => strokes)

/** The picture comes once the panel has slid in. */
const DRAWN = { timeout: 5000 }
const TESTER = { testerSince: '2026-12-29T09:00:00.000Z' }

const withQueryClient = (children: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
)

function openPanel() {
  render(
    withQueryClient(
      <div data-app-shell>
        <FeedbackKey user={TESTER} />
      </div>,
    ),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Faire un retour' }))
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

beforeEach(() => {
  vi.clearAllMocks()
  page.pagePicture.mockImplementation(() =>
    Promise.resolve(document.createElement('canvas')),
  )
  api.feedbackControllerSend.mockResolvedValue({ data: undefined })
})

describe('FeedbackKey (#1686)', () => {
  it('is not there for someone who is not a tester', () => {
    const { container } = render(
      withQueryClient(<FeedbackKey user={{ testerSince: null }} />),
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('sends the kind, the words and the covered picture', async () => {
    openPanel()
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
    openPanel()
    await screen.findByText('Sans image', undefined, DRAWN)
    words('La page reste blanche')
    fireEvent.click(sendKey())
    await waitFor(() => expect(api.feedbackControllerSend).toHaveBeenCalled())
    expect(sent().body.picture).toBeUndefined()
    expect(strokes.coveredJpeg).not.toHaveBeenCalled()
  })

  it('covers more of the picture, then comes back to the words', async () => {
    openPanel()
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
