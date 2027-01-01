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

// Its tile of the subscriptions reads one's own.
vi.mock('#/components/search', () => ({ Mosaic: () => null }))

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
const pass = (ms: number) => {
  for (let at = 0; at < ms; at += 50) act(() => void vi.advanceTimersByTime(50))
}
/** The step's gesture, played to its end: it is being looked at. */
const played = (step: number, device: 'phone' | 'computer') =>
  pass(demoLasts(step, device) - 400)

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

  it('goes on by itself, to its end', () => {
    render(<GuidedDemo />)
    for (const [at, step] of DEMO_STEPS.entries()) {
      expect(title()).toBe(step.title)
      pass(demoLasts(at, 'phone') + 50)
    }
    expect(title()).toBe(DEMO_END.title)
    pass(20000)
    expect(title()).toBe(DEMO_END.title)
  })

  it('passes one gesture, not two, when it was about to go on', () => {
    render(<GuidedDemo />)
    pass(demoLasts(0, 'phone') + 50)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[1].title)
    pass(600)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[2].title)
  })

  it('plays a gesture again from its start, at any moment', () => {
    render(<GuidedDemo />)
    played(0, 'phone')
    expect(screen.getByText('Dépensés en décembre')).toBeInTheDocument()
    press('Revoir')
    expect(title()).toBe(DEMO_STEPS[0].title)
    expect(screen.queryByText('Dépensés en décembre')).toBeNull()
  })

  it('tells what each part was worth, back along the curve', () => {
    render(<GuidedDemo />)
    for (const _ of DEMO_STEPS.slice(1)) press('Suivant')
    const shown = new Set<string>()
    for (let at = 0; at < 120; at++) {
      pass(50)
      const savings = screen.queryByText('Livret')?.querySelector('b')
      if (savings) shown.add(savings.textContent)
    }
    expect(shown.size).toBeGreaterThan(5)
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
