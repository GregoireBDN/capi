import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BACKUP_RETENTION_MONTHS } from '@capi/shared/privacy'
import { CONTROLLER } from './controller'
import { PosterRow } from '#/components/posters'
import { LegalPage } from './LegalPage'
import type { LegalPageId } from './LegalPage'
import { PRIVACY_POLICY } from './privacy-policy'
import { TERMS } from './terms'
import { TERMS_CARDS } from './terms-cards'

async function renderPage(page: LegalPageId) {
  const rootRoute = createRootRoute({
    component: () => (
      <LegalPage
        page={page}
        posters={<PosterRow label="L’essentiel" cards={TERMS_CARDS} />}
        sections={page === 'privacy' ? PRIVACY_POLICY : TERMS}
      />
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
    expect(screen.getByText(/Hostinger International/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Confidentialité' }),
    ).toHaveAttribute('href', '/confidentialite')
  })

  it('says which page is open, and its posters before the whole text', async () => {
    await renderPage('terms')
    expect(
      screen.getByRole('link', { name: 'Conditions', current: 'page' }),
    ).toBeInTheDocument()
    const posters = screen.getByRole('list', { name: 'L’essentiel' })
    expect(posters.children).toHaveLength(TERMS_CARDS.length)
    expect(posters).toHaveTextContent(/Gratuit, sans pub/)
  })

  it('says « tu » all along, as the app does', () => {
    const words = JSON.stringify([PRIVACY_POLICY, TERMS, TERMS_CARDS])
    expect(words).not.toMatch(/\b(vous|votre|vos)\b/i)
  })
})
