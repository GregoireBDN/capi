import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ROUTES } from '#/lib/routes'
import { AI_WORDS, AssistantOff } from '#/test/assistant-off'
import { PrivacyNotice } from './PrivacyNotice'
import { BACKUP_RETENTION_MONTHS } from '@capi/shared/privacy'
import { PRIVACY_FACTS } from './privacy-facts'

async function renderNotice({ assistant = true } = {}) {
  const rootRoute = createRootRoute({
    component: () =>
      assistant ? (
        <PrivacyNotice />
      ) : (
        <AssistantOff>
          <PrivacyNotice />
        </AssistantOff>
      ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<RouterProvider router={router} />)
  return screen.findByRole('list', { name: 'Vos données' })
}

describe('PrivacyNotice (#552)', () => {
  it('shows one row per fact, each answer written in full', async () => {
    const list = await renderNotice()
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(PRIVACY_FACTS.length)
    PRIVACY_FACTS.forEach((fact, index) => {
      expect(rows[index]).toHaveTextContent(fact.title)
      expect(rows[index]).toHaveTextContent(fact.detail)
    })
  })

  it('says nothing of Claude while « Assistant IA » is off (#1053)', async () => {
    const list = await renderNotice({ assistant: false })
    expect(within(list).getAllByRole('listitem')).toHaveLength(
      PRIVACY_FACTS.length - 1,
    )
    expect(list.textContent).not.toMatch(AI_WORDS)
  })

  it('says who can read the data and how long backups keep it', async () => {
    await renderNotice()
    expect(screen.getByText(/ne consulte pas vos données/)).toBeVisible()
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
