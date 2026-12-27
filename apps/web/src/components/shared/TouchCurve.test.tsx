import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TouchCurve } from './TouchCurve'

const points = [
  { cents: 100_000, label: 'Fin oct. 2026', month: '2026-10' },
  { cents: 120_000, label: 'Fin nov. 2026', month: '2026-11' },
  { cents: 130_000, label: 'Aujourd’hui', month: null },
]

/** A window as wide as a computer's, or a phone's. */
function windowIs(desk: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: desk,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

function curve(scale?: boolean) {
  return (
    <TouchCurve
      label="Patrimoine en fin de mois"
      testId="net-worth"
      points={points}
      active={null}
      onActive={() => {}}
      scale={scale}
    />
  )
}

describe('TouchCurve', () => {
  afterEach(() => vi.restoreAllMocks())

  it('is the bare curve to touch on a phone', () => {
    windowIs(false)
    render(curve())
    expect(screen.getByRole('slider')).toBeInTheDocument()
  })

  it('is a chart with its scale on a computer', () => {
    windowIs(true)
    render(curve())
    expect(screen.queryByRole('slider')).toBeNull()
    expect(
      screen.getByRole('table', { name: 'Patrimoine en fin de mois' }),
    ).toBeInTheDocument()
  })

  it('stays the bare curve on a computer when asked', () => {
    windowIs(true)
    render(curve(false))
    expect(screen.getByRole('slider')).toBeInTheDocument()
  })
})
