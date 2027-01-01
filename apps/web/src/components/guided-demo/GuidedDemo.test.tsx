import { DEMO_END, DEMO_STEPS, demoLasts } from '@capi/shared/guided-demo'
import { DEMO_AI } from '@capi/shared/guided-demo-words'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GuidedDemo } from './GuidedDemo'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))

const seeExample = vi.hoisted(() => vi.fn())
vi.mock('#/lib/example', () => ({
  seeExample,
  lookingAtExample: () => false,
}))

/** A computer with a mouse, or a phone; motion is always reduced. */
const watchedOn = (device: 'phone' | 'computer') =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') || device === 'computer',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const title = () => screen.getByRole('heading', { level: 1 }).textContent
/** The step's gesture, played to its end. */
const played = (step: number, device: 'phone' | 'computer') => {
  for (let ms = 0; ms <= demoLasts(step, device) + 200; ms += 50)
    act(() => void vi.advanceTimersByTime(50))
}

beforeEach(() => {
  vi.useFakeTimers()
  watchedOn('phone')
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
  // No layout in jsdom: the room the demo is drawn in.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(330)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  navigate.mockReset()
  seeExample.mockReset()
})

describe('GuidedDemo (#1913)', () => {
  it('goes from a gesture to the next, and back', () => {
    render(<GuidedDemo />)
    expect(title()).toBe(DEMO_STEPS[0].title)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[1].title)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(title()).toBe(DEMO_STEPS[2].title)
    press('Retour')
    press('Retour')
    press('Retour')
    expect(navigate).toHaveBeenCalledWith({ to: '/bienvenue', replace: true })
  })

  it('offers to see a gesture again once it was played', () => {
    render(<GuidedDemo />)
    expect(screen.getByText('Revoir').closest('button')).toHaveClass(
      'invisible',
    )
    played(0, 'phone')
    expect(screen.getByText('Revoir').closest('button')).not.toHaveClass(
      'invisible',
    )
    expect(screen.getByText('Dépensés en décembre')).toBeInTheDocument()
  })

  it.each(['phone', 'computer'] as const)(
    'has the assistant write the budget in Capi on a %s',
    (device) => {
      watchedOn(device)
      render(<GuidedDemo />)
      press('Suivant')
      press('Suivant')
      expect(screen.getByText(DEMO_AI.name)).toBeInTheDocument()
      played(2, device)
      expect(screen.getByText('Reste à dépenser')).toBeInTheDocument()
      // Beside the conversation on a computer, in its place on a phone.
      expect(screen.queryByText(DEMO_AI.name) !== null).toBe(
        device === 'computer',
      )
    },
  )

  it('is left at any moment', () => {
    render(<GuidedDemo />)
    press('Suivant')
    press('Quitter')
    expect(navigate).toHaveBeenCalledWith({ to: '/bienvenue', replace: true })
    navigate.mockReset()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(navigate).toHaveBeenCalledWith({ to: '/bienvenue', replace: true })
  })

  it('ends on one’s own figures, or on Capi whole', async () => {
    render(<GuidedDemo />)
    for (const _ of DEMO_STEPS) press('Suivant')
    expect(title()).toBe(DEMO_END.title)
    press(DEMO_END.mine)
    expect(navigate).toHaveBeenCalledWith({ to: '/bienvenue', replace: true })
    seeExample.mockRejectedValue(new Error('offline'))
    press(DEMO_END.free)
    expect(seeExample).toHaveBeenCalledOnce()
    // Not opened: the key can be pressed again.
    await act(async () => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByRole('button', { name: DEMO_END.free })).toBeEnabled()
    press(DEMO_END.again)
    expect(title()).toBe(DEMO_STEPS[0].title)
  })
})
