import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyDiscreet } from '@capi/shared/discreet'
import { useDiscreet } from '@capi/ui/lib/discreet'
import { APP_SCROLL_ID } from './app-scroll'
import { useKeptScroll } from './kept-scroll'

/** The shell's scrolling area, as a new page: at its top. */
function draw() {
  document.body.innerHTML = `<div id="${APP_SCROLL_ID}"></div>`
  const area = document.getElementById(APP_SCROLL_ID)!
  area.scrollTo = vi.fn()
  return area
}

const redrawn = () => document.documentElement.hasAttribute('data-redrawn')

describe('useKeptScroll', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    act(() => applyDiscreet(false))
    vi.useRealTimers()
  })

  it('puts the page back where it was once the amounts are hidden', () => {
    const area = draw()
    renderHook(() => useKeptScroll(useDiscreet()))
    area.scrollTop = 340
    act(() => applyDiscreet(true))
    expect(area.scrollTo).toHaveBeenCalledWith({
      top: 340,
      behavior: 'instant',
    })
    expect(redrawn()).toBe(true)
    act(() => vi.runAllTimers())
    expect(redrawn()).toBe(false)
  })

  it('leaves a page at its top alone', () => {
    const area = draw()
    renderHook(() => useKeptScroll(useDiscreet()))
    act(() => applyDiscreet(true))
    expect(area.scrollTo).not.toHaveBeenCalled()
    expect(redrawn()).toBe(false)
  })
})
