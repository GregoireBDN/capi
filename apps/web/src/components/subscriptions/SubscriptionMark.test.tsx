import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IconSheet } from './IconSheet'
import { SubscriptionMark } from './SubscriptionMark'

describe('SubscriptionMark', () => {
  it('paints a logo served by the app itself', () => {
    const { container } = render(
      <SubscriptionMark name="Netflix" color="red" />,
    )
    const glyph = container.querySelector<HTMLElement>(
      '[data-slot="brand-glyph"]',
    )
    expect(glyph?.dataset.brand).toBe('netflix')
    expect(glyph?.style.maskImage).toContain('/brands/netflix.svg')
  })

  it('keeps the initial for a brand it lacks', () => {
    const { container } = render(
      <SubscriptionMark name="Basic-Fit" color="red" />,
    )
    expect(container.textContent).toBe('B')
  })
})

describe('IconSheet', () => {
  it('picks a category icon from the sheet', async () => {
    const onChange = vi.fn()
    render(
      <IconSheet
        open
        onOpenChange={() => {}}
        name="Canal+"
        value={null}
        color="red"
        categoryIcon="tv"
        onChange={onChange}
      />,
    )
    await userEvent.type(
      screen.getByRole('searchbox', { name: /Chercher/ }),
      'télé',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Télévision' }))
    expect(onChange).toHaveBeenCalledWith('icon:tv')
  })

  it('suggests the logo found from the name', async () => {
    const onChange = vi.fn()
    render(
      <IconSheet
        open
        onOpenChange={() => {}}
        name="Spotify Famille"
        value="monogram"
        color="red"
        categoryIcon={null}
        onChange={onChange}
      />,
    )
    const [first] = screen.getAllByRole('button', { name: 'Spotify' })
    await userEvent.click(first)
    expect(onChange).toHaveBeenCalledWith('brand:spotify')
  })
})
