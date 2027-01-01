import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { IconBadgeField } from './IconBadgeField'

const open = () =>
  fireEvent.click(screen.getByRole('button', { name: /^Icône/ }))

describe('the badge that changes an icon', () => {
  it('takes a country’s flag for an envelope, found by its name', () => {
    const onFlag = vi.fn()
    render(
      <IconBadgeField
        value="plane"
        color="#1baf7a"
        onChange={vi.fn()}
        onFlag={onFlag}
      />,
    )
    open()
    fireEvent.click(screen.getByRole('radio', { name: 'Drapeaux' }))
    fireEvent.change(screen.getByLabelText('Chercher un pays'), {
      target: { value: 'grece' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Grèce' }))
    expect(onFlag).toHaveBeenCalledWith('flag-gr')
  })

  it('names the chosen flag and opens on the flags', () => {
    const { container } = render(
      <IconBadgeField
        value="flag-pt"
        color="#1baf7a"
        onChange={vi.fn()}
        onFlag={vi.fn()}
      />,
    )
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      '/flags/pt.svg',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Icône : Portugal' }))
    expect(screen.getByLabelText('Chercher un pays')).toBeTruthy()
  })

  it('has no flags for a category', () => {
    render(<IconBadgeField value="car" color="#1baf7a" onChange={vi.fn()} />)
    open()
    expect(screen.queryByRole('radio', { name: 'Drapeaux' })).toBeNull()
  })
})
