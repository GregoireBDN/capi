import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeTiles } from './ThemeTiles'

const theme = vi.hoisted(() => ({ mode: 'auto', setPreference: vi.fn() }))
vi.mock('#/lib/use-theme-preference', () => ({
  useThemePreference: () => theme,
}))

beforeEach(() => {
  vi.clearAllMocks()
  theme.mode = 'auto'
})

describe('ThemeTiles', () => {
  it('shows the three themes, the current one checked', () => {
    render(
      <>
        <h2 id="t">Thème</h2>
        <ThemeTiles labelledBy="t" />
      </>,
    )

    const group = screen.getByRole('radiogroup', { name: 'Thème' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Système' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('radio', { name: 'Clair' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('applies a theme at once, and keeps it when chosen again', async () => {
    const ue = userEvent.setup()
    render(<ThemeTiles labelledBy="t" />)

    await ue.click(screen.getByRole('radio', { name: 'Sombre' }))
    expect(theme.setPreference).toHaveBeenCalledWith('dark')

    theme.setPreference.mockClear()
    await ue.click(screen.getByRole('radio', { name: 'Système' }))
    expect(theme.setPreference).not.toHaveBeenCalled()
  })
})
