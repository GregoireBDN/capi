import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SkyPicker } from './SkyPicker'

const theme = vi.hoisted(() => ({ mode: 'light', setPreference: vi.fn() }))
vi.mock('#/lib/use-theme-preference', () => ({
  useThemePreference: () => theme,
}))

/** jsdom has none; the sky keeps a phone's width. */
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** jsdom measures nothing: a sky 300 px wide, its stops at 50, 150, 250. */
const WIDTH = 300

beforeEach(() => {
  vi.clearAllMocks()
  theme.mode = 'light'
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    value: WIDTH,
  })
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.getBoundingClientRect = () =>
    new DOMRect(0, 0, WIDTH, 190)
  document.elementFromPoint = () => null
})

function renderSky() {
  render(
    <>
      <h2 id="t">Apparence</h2>
      <SkyPicker labelledBy="t" />
    </>,
  )
  return screen.getByRole('radiogroup', { name: 'Apparence' })
    .previousElementSibling as HTMLElement
}

const chosen = () =>
  theme.setPreference.mock.calls.map(([value]) => value as string)

describe('SkyPicker (#1858)', () => {
  it('names the three themes, the current one checked', async () => {
    renderSky()
    expect(
      screen.getAllByRole('radio').map((radio) => radio.textContent),
    ).toEqual(['Clair', 'Système', 'Sombre'])
    expect(screen.getByRole('radio', { name: 'Clair' })).toBeChecked()

    const ue = userEvent.setup()
    await ue.click(screen.getByRole('radio', { name: 'Clair' }))
    expect(chosen()).toEqual([])
    await ue.click(screen.getByRole('radio', { name: 'Sombre' }))
    expect(chosen()).toEqual(['dark'])
  })

  it('takes the theme where the sun is let go', () => {
    const sky = renderSky()
    fireEvent.pointerDown(sky, { pointerId: 1, clientX: 50 })
    fireEvent.pointerMove(sky, { pointerId: 1, clientX: 240 })
    fireEvent.pointerUp(sky, { pointerId: 1, clientX: 240 })
    expect(chosen()).toEqual(['dark'])
  })

  it('takes the theme under a tap', () => {
    const sky = renderSky()
    fireEvent.pointerDown(sky, { pointerId: 1, clientX: 150 })
    fireEvent.pointerUp(sky, { pointerId: 1, clientX: 150 })
    expect(chosen()).toEqual(['auto'])
  })

  it('chooses nothing when the page scrolls instead', () => {
    const sky = renderSky()
    fireEvent.pointerDown(sky, { pointerId: 1, clientX: 50 })
    fireEvent.pointerMove(sky, { pointerId: 1, clientX: 200 })
    fireEvent.pointerCancel(sky, { pointerId: 1 })
    expect(chosen()).toEqual([])
  })
})
