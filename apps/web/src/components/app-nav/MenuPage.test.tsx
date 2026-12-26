import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UserDto } from '#/api/types.gen'
import { SIDEBAR_PAGES_STORAGE_KEY } from '#/lib/sidebar-pages'
import { MenuPage } from './MenuPage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children?: unknown }) => (
    <a href={to} {...props}>
      {children as never}
    </a>
  ),
}))
vi.mock('#/components/todos', () => ({ useTodos: () => [] }))
vi.mock('#/components/owed', () => ({
  owedSummaryQuery: {
    queryKey: ['owed-summary'],
    queryFn: () => ({ owedToMe: { totalCents: 0 } }),
  },
}))
vi.mock('#/lib/modules', () => ({
  useModules: () => () => true,
  useModuleOn: () => true,
}))
vi.mock('#/components/app-shell', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}))

function renderMenu() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MenuPage user={{ name: 'Owner Test' } as UserDto} />
    </QueryClientProvider>,
  )
}

const tiles = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((tile) => tile.textContent)

describe('MenuPage on a computer (#1475)', () => {
  beforeEach(() => localStorage.clear())

  it('lists the pages out of the sidebar as tiles', () => {
    renderMenu()
    const nav = within(screen.getByRole('navigation', { name: 'Autres pages' }))
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Bilans',
      'Réserves',
      'Salaire',
      'Relevés',
      'Documents',
      'Assistants',
    ])
  })

  it('« Modifier » moves a page between the sidebar and the Menu', async () => {
    renderMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Modifier' }))
    // The dashboard stays in the sidebar: not offered.
    expect(tiles('Dans la barre')).toEqual([
      'Budget',
      'Opérations',
      'Abonnements',
      'Patrimoine',
      'Dépenses partagées',
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Bilans' }))
    await userEvent.click(screen.getByRole('button', { name: 'Abonnements' }))
    expect(tiles('Dans la barre')).toEqual([
      'Budget',
      'Opérations',
      'Bilans',
      'Patrimoine',
      'Dépenses partagées',
    ])
    expect(tiles('Dans le Menu')[0]).toBe('Abonnements')
    expect(
      JSON.parse(localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY) ?? '[]'),
    ).toEqual([
      '/dashboard',
      '/budget',
      '/transactions',
      '/accounts',
      '/owed',
      '/month-review',
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Terminé' }))
    const nav = within(screen.getByRole('navigation', { name: 'Autres pages' }))
    expect(nav.getByRole('link', { name: 'Abonnements' })).toBeInTheDocument()
    expect(nav.queryByRole('link', { name: 'Bilans' })).toBeNull()
  })
})
