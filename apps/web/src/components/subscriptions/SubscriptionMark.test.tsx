import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IconField } from './IconField'
import { markOf, SubscriptionMark } from './SubscriptionMark'

describe('markOf (#1217)', () => {
  it('is automatic without a choice: the logo found, else the initial', () => {
    expect(markOf('Netflix', null)).toMatchObject({
      kind: 'brand',
      brand: { slug: 'netflix' },
    })
    expect(markOf('Basic-Fit', null)).toEqual({ kind: 'monogram' })
  })

  it('follows the owner’s choice', () => {
    expect(markOf('Netflix', 'monogram')).toEqual({ kind: 'monogram' })
    expect(markOf('Canal+', 'icon:tv')).toEqual({ kind: 'icon', name: 'tv' })
    expect(markOf('Ma box', 'brand:spotify')).toMatchObject({
      brand: { slug: 'spotify' },
    })
  })

  it('falls back to automatic on a choice the app no longer knows', () => {
    expect(markOf('Basic-Fit', 'brand:gone')).toEqual({ kind: 'monogram' })
    expect(markOf('Basic-Fit', 'icon:gone')).toEqual({ kind: 'monogram' })
  })
})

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

describe('IconField', () => {
  it('picks a category icon from the sheet', async () => {
    const onChange = vi.fn()
    render(
      <IconField
        name="Canal+"
        value={null}
        color="red"
        categoryIcon="tv"
        onChange={onChange}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Icône/ }))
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
      <IconField
        name="Spotify Famille"
        value="monogram"
        color="red"
        categoryIcon={null}
        onChange={onChange}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /Icône/ }))
    const [first] = screen.getAllByRole('button', { name: 'Spotify' })
    await userEvent.click(first)
    expect(onChange).toHaveBeenCalledWith('brand:spotify')
  })
})
