import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HoldingsList } from './HoldingsList'
import type { Holding, HoldingsSearch } from './HoldingsList'

const title = (at: number): Holding => ({
  id: `ZZ-${at}`,
  badge: null,
  name: `Titre ${at}`,
  detail: 'Action',
})

const searchOf = (search: Partial<HoldingsSearch>): HoldingsSearch => ({
  placeholder: 'Nom, code ou ISIN',
  typed: '',
  onType: vi.fn(),
  found: [title(1), title(2)],
  waiting: false,
  failed: false,
  onPick: vi.fn(),
  ...search,
})

/** What the list watches, told that it comes in sight. */
const seen: Array<() => void> = []
class Observer {
  constructor(tell: (entries: Array<{ isIntersecting: boolean }>) => void) {
    seen.push(() => tell([{ isIntersecting: true }]))
  }
  observe() {}
  disconnect() {}
}

describe('the list of what can be added (#1955)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    seen.length = 0
  })

  it('asks for the rest as its end comes near, page after page', () => {
    vi.stubGlobal('IntersectionObserver', Observer)
    const onMore = vi.fn()
    const list = (search: Partial<HoldingsSearch>) => (
      <HoldingsList held={[]} search={searchOf(search)} />
    )
    const { rerender } = render(list({ onMore }))
    act(() => seen.at(-1)!())
    expect(onMore).toHaveBeenCalledTimes(1)
    // On its way: nothing is watched, then the longer list is.
    rerender(list({ onMore: undefined }))
    expect(seen).toHaveLength(1)
    rerender(list({ onMore, found: [title(1), title(2), title(3)] }))
    act(() => seen.at(-1)!())
    expect(onMore).toHaveBeenCalledTimes(2)
  })

  it('keeps « Ajouter à la main », whatever is found or held', async () => {
    const onByHand = vi.fn()
    const held = [{ ...title(1), amount: '306 €' }]
    const list = (search: Partial<HoldingsSearch>) => (
      <HoldingsList held={held} search={searchOf(search)} onByHand={onByHand} />
    )
    const { rerender } = render(list({}))
    // What is held is there once, then what can be added.
    expect(screen.getAllByText('Titre 1')).toHaveLength(1)
    expect(screen.getByText('Titre 2')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Ajouter à la main' }),
    )
    rerender(list({ typed: 'zzzz', found: [] }))
    expect(screen.getByText('Rien à ce nom')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Ajouter à la main' }),
    )
    expect(onByHand).toHaveBeenCalledTimes(2)
  })
})
