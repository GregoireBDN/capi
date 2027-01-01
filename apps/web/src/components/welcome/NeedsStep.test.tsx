import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS } from '@capi/shared/modules'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { NeedsStep } from './NeedsStep'

const api = vi.hoisted(() => ({
  modulesControllerChoose: vi.fn(),
  welcomeControllerSummary: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: vi.fn() }),
}))

const defaults = MODULE_IDS.map((id) => ({
  id,
  enabled: MODULES[id].defaultOn,
}))

async function renderNeeds(props: { last?: boolean } = {}) {
  const onDone = vi.fn()
  const onBack = vi.fn()
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ModulesProvider value={defaults}>
        <NeedsStep last onBack={onBack} onDone={onDone} {...props} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
  await screen.findByRole('img', { name: '1 sur 10' })
  return { onDone, onBack }
}

const pick = (name: string) =>
  userEvent.click(screen.getByRole('button', { name }))
const asked = () => screen.getByRole('heading', { level: 2 }).textContent
const enabled = () =>
  api.modulesControllerChoose.mock.calls[0]?.[0].body.enabled as string[]

/** The card asked, pulled by `by` pixels and let go. */
function swipe(by: number) {
  const card = screen.getByRole('heading', { level: 2 }).parentElement!
  card.setPointerCapture = vi.fn()
  fireEvent.pointerDown(card, { clientX: 200, pointerId: 1 })
  fireEvent.pointerMove(card, { clientX: 200 + by, pointerId: 1 })
  fireEvent.pointerUp(card, { clientX: 200 + by, pointerId: 1 })
}

beforeEach(() => {
  api.modulesControllerChoose.mockReset().mockResolvedValue({ data: {} })
  api.welcomeControllerSummary.mockReset().mockResolvedValue({
    data: {
      month: null,
      recurring: { count: 6, monthlyCents: 8_700 },
      savedCents: null,
      suggested: ['subscriptions'],
    },
    response: { ok: true, status: 200 },
  })
})

describe('NeedsStep (#1910)', () => {
  it('asks one thing at a time, and saves what was said « Oui » at the end', async () => {
    const { onDone } = await renderNeeds()
    expect(asked()).toBe('Voir tes abonnements ?')
    await pick('Oui')
    for (let card = 2; card <= 10; card += 1) await pick('Non')
    expect(
      screen.getByRole('heading', { name: 'Tu gardes 1 chose' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Voir tes abonnements' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(api.modulesControllerChoose).not.toHaveBeenCalled()
    await pick('C’est parti')
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(enabled()).toEqual(['subscriptions'])
  })

  it('takes a swipe and the arrow keys, a short pull for nothing', async () => {
    await renderNeeds()
    swipe(40)
    expect(screen.getByRole('img', { name: '1 sur 10' })).toBeInTheDocument()
    swipe(140)
    expect(screen.getByRole('img', { name: '2 sur 10' })).toBeInTheDocument()
    swipe(-140)
    await userEvent.keyboard('{ArrowRight}{ArrowLeft}')
    expect(screen.getByRole('img', { name: '5 sur 10' })).toBeInTheDocument()
    for (let card = 5; card <= 10; card += 1) await pick('Non')
    expect(
      screen.getByRole('heading', { name: 'Tu gardes 2 choses' }),
    ).toBeInTheDocument()
  })

  it('brings a card back with its answer, then leaves the cards', async () => {
    const { onBack } = await renderNeeds()
    expect(screen.getByRole('button', { name: 'Non' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await pick('Non')
    await pick('Retour')
    expect(asked()).toBe('Voir tes abonnements ?')
    expect(screen.getByRole('button', { name: 'Non' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(onBack).not.toHaveBeenCalled()
    await pick('Retour')
    expect(onBack).toHaveBeenCalled()
  })

  it('changes any answer in the list at the end', async () => {
    const { onDone } = await renderNeeds()
    for (let card = 1; card <= 10; card += 1) await pick('Non')
    await pick('Mettre de côté')
    expect(
      screen.getByRole('heading', { name: 'Tu gardes 1 chose' }),
    ).toBeInTheDocument()
    await pick('C’est parti')
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(enabled()).toEqual(['envelopes'])
  })

  it('goes on to the code when it is not the last screen', async () => {
    await renderNeeds({ last: false })
    for (let card = 1; card <= 10; card += 1) await pick('Non')
    expect(
      screen.getByRole('heading', { name: 'On fait simple' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled()
  })
})
