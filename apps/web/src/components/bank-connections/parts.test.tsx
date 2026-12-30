import { act, fireEvent, render } from '@testing-library/react'
import { LandmarkIcon } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BankDisc, BankTile } from './parts'

afterEach(() => vi.useRealTimers())

const picture = (container: HTMLElement) => container.querySelector('img')!

describe('a bank’s logo that does not come', () => {
  it('gives its place to the bank’s initial, never to a broken picture', () => {
    const { container } = render(<BankTile name="BNP Paribas" />)
    expect(picture(container).hidden).toBe(false)
    expect(container.textContent).toBe('')

    fireEvent.error(picture(container))

    expect(picture(container).hidden).toBe(true)
    expect(container.textContent).toBe('B')
  })

  it('gives its place to the account’s icon on a disc', () => {
    const { container } = render(<BankDisc name="CIC" icon={LandmarkIcon} />)
    expect(container.querySelector('svg')).toBeNull()

    fireEvent.error(picture(container))

    expect(picture(container).hidden).toBe(true)
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('is asked again by itself, and takes its place back once it comes', () => {
    vi.useFakeTimers()
    const { container } = render(<BankTile name="BNP Paribas" />)
    const first = picture(container)
    fireEvent.error(first)

    act(() => void vi.advanceTimersByTime(2_000))

    // A new element: the browser asks for the file again.
    const second = picture(container)
    expect(second).not.toBe(first)
    expect(second.getAttribute('src')).toBe('/banks/bnp.png')
    expect(container.textContent).toBe('B')

    fireEvent.load(second)

    expect(picture(container).hidden).toBe(false)
    expect(container.textContent).toBe('')
  })

  it('is asked again when the network comes back', () => {
    const { container } = render(<BankTile name="BNP Paribas" />)
    const first = picture(container)
    fireEvent.error(first)

    act(() => void window.dispatchEvent(new Event('online')))

    expect(picture(container)).not.toBe(first)
  })
})
