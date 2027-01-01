import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AccountLogo } from './AccountLogo'
import { PageTile } from './PageTile'

const tiles = () => screen.getAllByTestId('page-tile')

describe('PageTile', () => {
  it('has one shape for a page and for an account (#1636)', () => {
    render(
      <>
        <PageTile icon={<svg />} />
        <AccountLogo type="brokerage" />
      </>,
    )
    for (const tile of tiles())
      expect(tile).toHaveStyle({ borderRadius: '35%' })
  })

  it('gives an invested account its colour, a cash one the page’s blue', () => {
    render(
      <>
        <AccountLogo type="brokerage" />
        <AccountLogo type="checking" />
      </>,
    )
    const [invested, cash] = tiles()
    expect(invested.style.background).toBe('var(--chart-7)')
    expect(cash.style.background).toBe('')
  })
})
