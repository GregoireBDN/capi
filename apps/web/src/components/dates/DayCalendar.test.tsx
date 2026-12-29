import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DayCalendar } from './DayCalendar'

describe('DayCalendar', () => {
  it('reaches a day years ago from its lists, never past today (#1556)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <DayCalendar value="2026-11-20" today="2026-11-20" onChange={onChange} />,
    )
    const months = screen.getByRole('combobox', { name: 'Choisir le mois' })
    expect(within(months).getAllByRole('option')).toHaveLength(11)
    expect(screen.getByText('21').closest('button')).toBeDisabled()
    await user.selectOptions(
      screen.getByRole('combobox', { name: "Choisir l'année" }),
      '2019',
    )
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Choisir le mois' }),
      '2',
    )
    await user.click(screen.getByText('15').closest('button')!)
    expect(onChange).toHaveBeenCalledWith('2019-03-15')
  })
})
