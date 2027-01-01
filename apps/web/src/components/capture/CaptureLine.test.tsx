import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { CaptureLine } from './CaptureLine'

/** Synthetic data only. */
const LINE: CaptureInboxLineDto = {
  id: 'l1',
  day: '2026-12-15',
  amountCents: -2_385,
  merchant: 'Épicerie test',
  card: 'Carte test',
  source: 'apple_pay',
  capturedAmount: null,
  capturedCurrency: null,
  categoryId: 'groceries',
  accountId: 'a1',
  newCard: false,
  doubt: null,
}

function setup(line = LINE) {
  const onOpen = vi.fn()
  render(
    <ul>
      <CaptureLine line={line} year="2026" onOpen={onOpen} />
    </ul>,
  )
  return onOpen
}

describe('CaptureLine (#1017)', () => {
  it('shows the source, merchant, day and amount', () => {
    setup()
    const row = screen.getByRole('button')
    expect(row).toHaveTextContent('Épicerie test')
    expect(row).toHaveTextContent('15 déc. · Apple Pay')
    expect(row).not.toHaveTextContent('Carte test')
    expect(row.textContent.replace(/\s/g, ' ')).toContain('23,85 €')
    expect(screen.getByRole('img', { name: 'Apple Pay' })).toBeTruthy()
  })

  it('opens its panel on a tap', () => {
    const onOpen = setup()
    fireEvent.click(screen.getByRole('button'))
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('writes a foreign capture as typed', () => {
    setup({
      ...LINE,
      amountCents: 0,
      capturedAmount: '-18.990',
      capturedCurrency: 'USD',
      categoryId: null,
    })
    expect(
      screen.getByRole('button').textContent.replace(/\s/g, ' '),
    ).toContain('−18,99 USD')
  })
})
