import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
      <MenuPage />
    </QueryClientProvider>,
  )
}

const rows = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)

describe('MenuPage on a phone (#1934)', () => {
  it('groups the pages in three named blocks', () => {
    renderMenu()
    const nav = within(
      screen.getByRole('navigation', { name: 'Toutes les pages' }),
    )
    const block = (name: string) =>
      within(nav.getByRole('list', { name }))
        .getAllByRole('link')
        .map((link) => link.textContent)
    expect(block('Au quotidien')).toEqual(['Abonnements', 'Bilans'])
    expect(block('Avoirs')).toEqual([
      'Patrimoine',
      'Réserves',
      'Salaire',
      'Remboursements',
    ])
    expect(block('Outils')).toEqual(['Relevés', 'Documents', 'Assistants'])
  })
})

describe('MenuPage on a computer (#1475)', () => {
  beforeEach(() => localStorage.clear())

  it('lists the pages out of the sidebar as rows', () => {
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

  it('« Modifier » shows two columns, the dashboard pinned first', async () => {
    renderMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Modifier' }))
    expect(rows('Barre')).toEqual([
      'Tableau de bord',
      'Budget',
      'Opérations',
      'Abonnements',
      'Patrimoine',
      'Remboursements',
    ])
    expect(rows('Menu')[0]).toBe('Bilans')
    // The dashboard cannot be moved.
    expect(
      screen.queryByRole('button', { name: 'Déplacer Tableau de bord' }),
    ).toBeNull()
  })

  it('moves a page with the arrows, across columns and in its column', async () => {
    renderMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Modifier' }))

    screen.getByRole('button', { name: 'Déplacer Bilans' }).focus()
    await userEvent.keyboard('{ArrowLeft}')
    screen.getByRole('button', { name: 'Déplacer Bilans' }).focus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    screen.getByRole('button', { name: 'Déplacer Abonnements' }).focus()
    await userEvent.keyboard('{ArrowRight}')

    expect(rows('Barre')).toEqual([
      'Tableau de bord',
      'Budget',
      'Opérations',
      'Bilans',
      'Patrimoine',
      'Remboursements',
    ])
    expect(rows('Menu').at(-1)).toBe('Abonnements')
    expect(
      JSON.parse(localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY) ?? '{}'),
    ).toEqual({
      bar: ['/budget', '/transactions', '/month-review', '/accounts', '/owed'],
      menu: [
        '/reserves',
        '/salary',
        '/import',
        '/documents',
        '/assistants',
        '/subscriptions',
      ],
    })

    await userEvent.click(screen.getByRole('button', { name: 'Terminé' }))
    const nav = within(screen.getByRole('navigation', { name: 'Autres pages' }))
    expect(nav.getAllByRole('link').at(-1)).toHaveTextContent('Abonnements')
    expect(nav.queryByRole('link', { name: 'Bilans' })).toBeNull()
  })
})
