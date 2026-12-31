import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeedbackDto } from '#/api/types.gen'
import { ClaudeReadsRow } from './ClaudeReadsRow'
import { FeedbackPage } from './FeedbackPage'
import { sentLabel } from './sent'

const api = vi.hoisted(() => ({
  adminFeedbackControllerList: vi.fn(),
  adminFeedbackControllerPicture: vi.fn(),
  adminFeedbackControllerSetState: vi.fn(),
  adminFeedbackControllerRemove: vi.fn(),
  reportAccessControllerRead: vi.fn(),
  adminUsageControllerRead: vi.fn(),
  reportAccessControllerSet: vi.fn(),
}))
vi.mock('#/api', () => api)

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

/** Invented testers and words. */
const sent = (over: Partial<FeedbackDto>): FeedbackDto => ({
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Camille',
  kind: 'bug',
  text: 'Le budget ne s’ouvre pas',
  hasPicture: true,
  screen: 'budget',
  platform: 'app',
  appVersion: '0.16.0',
  device: 'iOS 26.1, 390x844',
  state: 'new',
  sentAt: new Date().toISOString(),
  settledAt: null,
  ...over,
})
const LIST = [
  sent({}),
  sent({
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Noa',
    kind: 'idea',
    text: null,
    state: 'done',
    hasPicture: true,
  }),
]

const show = (page = <FeedbackPage />) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {page}
    </QueryClientProvider>,
  )
const openFirst = async () => {
  await userEvent.click(
    await screen.findByRole('button', { name: /budget ne/ }),
  )
  return within(await screen.findByRole('dialog'))
}

beforeEach(() => {
  vi.clearAllMocks()
  api.adminFeedbackControllerList.mockImplementation(() => ok(LIST))
  api.adminFeedbackControllerPicture.mockImplementation(() =>
    ok({ picture: 'data:image/jpeg;base64,AAAA' }),
  )
  api.adminFeedbackControllerSetState.mockImplementation(() =>
    ok(undefined, 204),
  )
  api.adminFeedbackControllerRemove.mockImplementation(() => ok(undefined, 204))
})

describe('Retours (#1688)', () => {
  it('sorts them by what is left to do', async () => {
    show()
    const fresh = await screen.findByRole('list', { name: 'Nouveaux' })
    expect(fresh).toHaveTextContent('Le budget ne s’ouvre pas')
    expect(screen.getByRole('list', { name: 'Réglés' })).toHaveTextContent(
      'Une image',
    )
    expect(screen.queryByRole('list', { name: 'À faire' })).toBeNull()
    expect(screen.getByText('1 à traiter')).toBeInTheDocument()
  })

  it('says who, where and when, never the device', async () => {
    show()
    const panel = await openFirst()
    expect(panel.getByText('Camille')).toBeInTheDocument()
    expect(
      panel.getByText('Budget, dans l’app · aujourd’hui'),
    ).toBeInTheDocument()
    expect(panel.queryByText(/iOS|390x844/)).toBeNull()
  })

  it('says that a missed question comes from the assistant (#1715)', async () => {
    api.adminFeedbackControllerList.mockImplementation(() =>
      ok([
        sent({
          kind: 'answer',
          text: 'mes dépenses en ligne\n\nAttendu : sur internet',
          hasPicture: false,
          screen: null,
        }),
      ]),
    )
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: /dépenses en ligne/ }),
    )
    const panel = within(await screen.findByRole('dialog'))
    expect(
      panel.getByText('Demander à Capi, dans l’app · aujourd’hui'),
    ).toBeInTheDocument()
    expect(panel.getByText('Ça répond à côté')).toBeInTheDocument()
  })

  it('settles one, and closes', async () => {
    show()
    const panel = await openFirst()
    await userEvent.click(panel.getByRole('button', { name: 'Réglé' }))
    expect(api.adminFeedbackControllerSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: LIST[0]?.id },
        body: { state: 'done' },
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('asks before deleting', async () => {
    show()
    const panel = await openFirst()
    await userEvent.click(panel.getByRole('button', { name: 'Supprimer' }))
    expect(api.adminFeedbackControllerRemove).not.toHaveBeenCalled()
    const question = within(
      await screen.findByRole('dialog', { name: 'Supprimer ce retour\u00a0?' }),
    )
    await userEvent.click(question.getByRole('button', { name: 'Supprimer' }))
    expect(api.adminFeedbackControllerRemove).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: LIST[0]?.id } }),
    )
  })
})

describe('« Claude lit les retours » (#1701)', () => {
  it('opens the report to his own account', async () => {
    let open = false
    api.reportAccessControllerRead.mockImplementation(() => ok({ open }))
    api.reportAccessControllerSet.mockImplementation(({ body }) => {
      open = body.open
      return ok(undefined, 204)
    })
    show(<ClaudeReadsRow />)
    const toggle = await screen.findByRole('switch', {
      name: /Claude lit les retours/,
    })
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    expect(api.reportAccessControllerSet).toHaveBeenCalledTimes(1)
  })
})

describe('sentLabel', () => {
  it('counts days in Europe/Paris', () => {
    const late = sent({ sentAt: '2026-12-28T23:30:00.000Z' })
    expect(sentLabel(late, new Date('2026-12-29T10:00:00.000Z'))).toBe(
      'aujourd’hui',
    )
  })
})
