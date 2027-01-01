import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DayCalendar } from './DayCalendar'

describe('DayCalendar', () => {
  it('reaches a day years ago through its months, never past today (#1556)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <DayCalendar value="2026-11-20" today="2026-11-20" onChange={onChange} />,
    )
    expect(screen.getByText('21').closest('button')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()
    await user.click(
      screen.getByRole('button', { name: 'Novembre 2026, changer de mois' }),
    )
    expect(screen.getByRole('button', { name: 'Décembre 2026' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Année suivante' }),
    ).toBeDisabled()
    for (let year = 2026; year > 2019; year--)
      await user.click(screen.getByRole('button', { name: 'Année précédente' }))
    await user.click(screen.getByRole('button', { name: 'Mars 2019' }))
    await user.click(screen.getByText('15').closest('button')!)
    expect(onChange).toHaveBeenCalledWith('2019-03-15')
  })

  it('shows the days of its month alone (#1655)', () => {
    render(
      <DayCalendar value="2026-12-12" today="2026-12-16" onChange={vi.fn()} />,
    )
    expect(
      screen.getAllByRole('button', { name: /\d décembre 2026/ }),
    ).toHaveLength(31)
    expect(
      screen.queryByRole('button', { name: /(novembre|janvier) 20/ }),
    ).not.toBeInTheDocument()
  })
})
