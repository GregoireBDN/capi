import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BACKUP_RETENTION_MONTHS } from '#/components/privacy/privacy-facts'
import { CONTROLLER } from './controller'
import { LegalPage } from './LegalPage'
import { PRIVACY_POLICY } from './privacy-policy'
import { TERMS } from './terms'

async function renderPage(page: 'privacy' | 'terms') {
  const rootRoute = createRootRoute({
    component: () =>
      page === 'privacy' ? (
        <LegalPage
          title="Confidentialité"
          sections={PRIVACY_POLICY}
          other="terms"
        />
      ) : (
        <LegalPage title="Conditions" sections={TERMS} other="privacy" />
      ),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1 })
}

describe('LegalPage (#571)', () => {
  it('shows one folded row per question of the policy', async () => {
    await renderPage('privacy')
    for (const section of PRIVACY_POLICY)
      expect(screen.getByText(section.title)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conditions' })).toHaveAttribute(
      'href',
      '/conditions',
    )
  })

  it('says who is responsible, how to reach them and the CNIL', async () => {
    await renderPage('privacy')
    expect(
      screen.getByText(new RegExp(CONTROLLER.name), { exact: false }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: CONTROLLER.email })[0],
    ).toHaveAttribute('href', `mailto:${CONTROLLER.email}`)
    expect(
      screen.getByRole('link', { name: 'cnil.fr/plaintes' }),
    ).toHaveAttribute('href', 'https://www.cnil.fr/fr/plaintes')
  })

  it('says how long backups keep a deleted account, as the notice does', async () => {
    await renderPage('privacy')
    expect(
      screen.getByText(new RegExp(`jusqu’à ${BACKUP_RETENTION_MONTHS} mois`)),
    ).toBeInTheDocument()
  })

  it('names the host in the legal notice', async () => {
    await renderPage('terms')
    expect(screen.getByText(/Hébergeur : Hostinger/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Confidentialité' }),
    ).toHaveAttribute('href', '/confidentialite')
  })
})
