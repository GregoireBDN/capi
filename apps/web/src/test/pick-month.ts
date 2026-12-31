import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Opens the picker from the month under the title and taps `month`. */
export async function pickMonth(user: UserEvent, month: string) {
  await user.click(screen.getByRole('button', { name: /, choisir un mois/ }))
  const picker = within(await screen.findByRole('dialog'))
  await user.click(
    picker.getByRole('button', { name: new RegExp(`^${month}`) }),
  )
}
