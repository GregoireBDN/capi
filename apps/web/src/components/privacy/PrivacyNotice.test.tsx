import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ROUTES } from '#/lib/routes'
import { PrivacyNotice } from './PrivacyNotice'
import { BACKUP_RETENTION_MONTHS, PRIVACY_FACTS } from './privacy-facts'

async function renderNotice() {
  const rootRoute = createRootRoute({ component: PrivacyNotice })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<RouterProvider router={router} />)
  return screen.findByRole('button', { name: /Vos relevés/ })
}

describe('PrivacyNotice (#552)', () => {
  it('shows one tile per fact, every answer folded', async () => {
    await renderNotice()
    for (const fact of PRIVACY_FACTS) {
      expect(
        screen.getByRole('button', { name: new RegExp(fact.title) }),
      ).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByText(fact.detail)).not.toBeInTheDocument()
    }
  })

  it('a tap shows the whole answer, a second tap folds it', async () => {
    const user = userEvent.setup()
    const tile = await renderNotice()
    const who = screen.getByRole('button', { name: /L’admin/ })

    await user.click(who)
    expect(who).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/peut techniquement tout lire/)).toBeVisible()

    await user.click(tile)
    expect(who).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/peut techniquement tout lire/)).toBeNull()
    expect(screen.getByText(/Les relevés que vous importez/)).toBeVisible()

    await user.click(tile)
    expect(screen.queryByText(/Les relevés que vous importez/)).toBeNull()
  })

  it('says how long backups keep a copy', async () => {
    const user = userEvent.setup()
    await renderNotice()
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`${BACKUP_RETENTION_MONTHS} mois de copies`),
      }),
    )
    expect(
      screen.getByText(new RegExp(`jusqu’à ${BACKUP_RETENTION_MONTHS} mois`)),
    ).toBeVisible()
  })

  it('links to the download and the account deletion', async () => {
    await renderNotice()
    expect(
      screen.getByRole('link', { name: 'Télécharger mes données' }),
    ).toHaveAttribute('href', ROUTES.settingsData)
    expect(
      screen.getByRole('link', { name: 'Supprimer mon compte' }),
    ).toHaveAttribute('href', ROUTES.settingsDanger)
  })
})
