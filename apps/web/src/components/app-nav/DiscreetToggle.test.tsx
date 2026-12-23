import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DISCREET_STORAGE_KEY,
  HIDDEN_AMOUNT,
  setDiscreet,
} from '@capi/ui/lib/discreet'
import { formatCents } from '@capi/shared/money'
import { DiscreetToggle } from './DiscreetToggle'

describe('DiscreetToggle (#888)', () => {
  afterEach(() => setDiscreet(false))

  it('hides the amounts in one tap and shows them again', async () => {
    const user = userEvent.setup()
    render(<DiscreetToggle />)
    const eye = screen.getByRole('button', { name: 'Masquer les montants' })
    expect(eye).toHaveAttribute('aria-pressed', 'false')

    await user.click(eye)
    const shown = screen.getByRole('button', { name: 'Afficher les montants' })
    expect(shown).toHaveAttribute('aria-pressed', 'true')
    expect(formatCents(4200)).toBe(HIDDEN_AMOUNT)
    expect(localStorage.getItem(DISCREET_STORAGE_KEY)).toBe('1')
    expect(document.documentElement).toHaveAttribute('data-discreet')

    await user.click(shown)
    expect(formatCents(4200)).not.toBe(HIDDEN_AMOUNT)
    expect(localStorage.getItem(DISCREET_STORAGE_KEY)).toBeNull()
    expect(document.documentElement).not.toHaveAttribute('data-discreet')
  })
})
