import { DEMO_END, DEMO_STEPS, demoLasts } from '@capi/shared/guided-demo'
import { DEMO_AI } from '@capi/shared/guided-demo-words'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GuidedDemo } from './GuidedDemo'

const leave = vi.fn()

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
  leave.mockReset()
  seeExample.mockReset()
})

describe('GuidedDemo (#1913)', () => {
  it('goes from a gesture to the next, and back', () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    expect(title()).toBe(DEMO_STEPS[0].title)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[1].title)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(title()).toBe(DEMO_STEPS[2].title)
    // Back to one just seen: its part of the bar.
    press(DEMO_STEPS[0].title)
    expect(title()).toBe(DEMO_STEPS[0].title)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(title()).toBe(DEMO_STEPS[0].title)
    expect(leave).not.toHaveBeenCalled()
  })

  it('goes on by itself, to its end', () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    for (const [at, step] of DEMO_STEPS.entries()) {
      expect(title()).toBe(step.title)
      pass(demoLasts(at, 'phone') + 50)
    }
    expect(title()).toBe(DEMO_END.title)
    pass(20000)
    expect(title()).toBe(DEMO_END.title)
  })

  it('passes one gesture, not two, when it was about to go on', () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    pass(demoLasts(0, 'phone') + 50)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[1].title)
    pass(600)
    press('Suivant')
    expect(title()).toBe(DEMO_STEPS[2].title)
  })

  it('plays a gesture again from its start, at any moment', () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    played(0, 'phone')
    expect(screen.getByText('Dépensés en décembre')).toBeInTheDocument()
    press(DEMO_STEPS[0].title)
    expect(title()).toBe(DEMO_STEPS[0].title)
    expect(screen.queryByText('Dépensés en décembre')).toBeNull()
  })

  it('tells what each part was worth, back along the curve', () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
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
      render(
        <GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />,
      )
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
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    press('Suivant')
    expect(screen.getByRole('link', { name: 'Passer' })).toBeVisible()
    press('Passer la démo')
    expect(leave).toHaveBeenCalledOnce()
    leave.mockReset()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(leave).toHaveBeenCalledOnce()
  })

  it('ends on one’s own figures, or on Capi whole', async () => {
    render(<GuidedDemo bar={<a href="/dashboard">Passer</a>} onLeave={leave} />)
    for (const _ of DEMO_STEPS) press('Suivant')
    expect(title()).toBe(DEMO_END.title)
    press(DEMO_END.mine)
    expect(leave).toHaveBeenCalledOnce()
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
