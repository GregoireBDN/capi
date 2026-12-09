import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ChannelChoice } from './ChannelChoice'

describe('ChannelChoice (#899)', () => {
  it('is a radio group of three named rows, the chosen one checked', () => {
    render(
      <ChannelChoice value="email" pushLocked={false} onChange={vi.fn()} />,
    )
    expect(screen.getByRole('radiogroup', { name: 'Où' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Téléphone' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('radio', { name: 'Email' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('radio', { name: 'Les deux' })).toBeInTheDocument()
  })

  it('chooses on a tap, never again for the chosen row', async () => {
    const onChange = vi.fn()
    render(
      <ChannelChoice value="push" pushLocked={false} onChange={onChange} />,
    )
    await userEvent.click(screen.getByRole('radio', { name: 'Téléphone' }))
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('radio', { name: 'Les deux' }))
    expect(onChange).toHaveBeenCalledWith('both')
  })

  it('moves and chooses with the arrow keys, skipping a locked phone', async () => {
    const onChange = vi.fn()
    render(<ChannelChoice value="both" pushLocked onChange={onChange} />)
    expect(screen.getByRole('radio', { name: 'Téléphone' })).toBeDisabled()
    screen.getByRole('radio', { name: 'Les deux' }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(onChange).toHaveBeenLastCalledWith('email')
    await userEvent.keyboard('{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith('both')
  })
})
