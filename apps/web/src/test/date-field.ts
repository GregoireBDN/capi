import { formatMonth } from '@capi/shared/calendar'
import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Turns the calendar open on screen (`DayGrid`, #1655) to a day, and taps it. */
async function pickInGrid(user: UserEvent, day: string): Promise<void> {
  const name = await screen.findByRole('button', { name: /changer de mois/ })
  const grid = name.closest<HTMLElement>('[data-slot=day-grid]')!
  const inGrid = within(grid)
  const year = Number(day.slice(0, 4))
  await user.click(name)
  const shown = () =>
    Number.parseInt(
      inGrid
        .getByRole('button', { name: /revenir aux jours/ })
        .getAttribute('aria-label')!,
      10,
    )
  while (shown() !== year) {
    const key = shown() > year ? 'Année précédente' : 'Année suivante'
    await user.click(inGrid.getByRole('button', { name: key }))
  }
  await user.click(
    inGrid.getByRole('button', { name: formatMonth(day.slice(0, 7)) }),
  )
  const cell = grid.querySelector(`[data-day="${day}"] button`)
  if (!(cell instanceof HTMLElement)) throw new Error(`No ${day} to pick`)
  await user.click(cell)
}

/**
 * Picks `day` (`YYYY-MM-DD`) in a `DateField` (#488) as the owner would:
 * opens its calendar, chooses the year and the month, then taps the day.
 */
export async function pickDay(
  user: UserEvent,
  field: HTMLElement,
  day: string,
): Promise<void> {
  await user.click(field)
  await pickInGrid(user, day)
}

/**
 * Picks `day` in a money panel (#1631): its field (« Versé jusqu’au »,
 * « Jour ») opens the calendar in the panel's place, and the day goes back.
 */
export async function pickPanelDay(
  user: UserEvent,
  label: string,
  day: string,
): Promise<void> {
  await user.click(
    screen.getByRole('button', { name: new RegExp(`^${label}`) }),
  )
  await pickInGrid(user, day)
}
