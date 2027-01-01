import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { pickCategory } from '#/test/category-picker'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { wheelColor, wheelSpot } from '@capi/shared/color-wheel'
import type { CategoryDto } from '#/api/types.gen'
import { CategoriesPage } from './CategoriesPage'

const api = vi.hoisted(() => ({
  categoriesControllerList: vi.fn(),
  categoriesControllerCreate: vi.fn(),
  categoriesControllerUpdate: vi.fn(),
  categoriesControllerUsage: vi.fn(),
  categoriesControllerRemove: vi.fn(),
  accountsControllerList: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

/** Synthetic categories only. */
function category(
  id: string,
  name: string,
  kind: CategoryDto['kind'],
  overrides: Partial<CategoryDto> = {},
): CategoryDto {
  return {
    id,
    slug: name.toLowerCase(),
    name,
    kind,
    color: '#2a78d6',
    icon: 'shopping-cart',
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const GROCERIES = category('c1', 'Courses', 'expense')
const RESTAURANTS = category('c2', 'Restaurants', 'expense')
const SALARY = category('c3', 'Salaire', 'income')
const OLD = category('c4', 'Ancienne', 'expense', {
  archivedAt: '2026-10-01T00:00:00.000Z',
})

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

/** A line of the panel that opens a page: « Couleur », « Bleu ». */
const line = (label: string, value: string) =>
  screen.getByRole('button', {
    name: (said) => said.replace(' ', '') === label + value,
  })

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <CategoriesPage />
    </QueryClientProvider>,
  )
  return { invalidate }
}

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  api.categoriesControllerList.mockImplementation(() =>
    ok([GROCERIES, RESTAURANTS, OLD, SALARY]),
  )
  api.categoriesControllerUsage.mockImplementation(() =>
    ok({ transactions: 12, rules: 0, budgets: 0, recurringItems: 0 }),
  )
  api.categoriesControllerUpdate.mockImplementation(
    ({ body }: { body: Partial<CategoryDto> }) => ok({ ...GROCERIES, ...body }),
  )
})

describe('CategoriesPage', () => {
  it('shows one kind at a time and its archived ones apart', async () => {
    const user = userEvent.setup()
    renderPage()

    const expenses = await screen.findByRole('list', { name: 'Dépenses' })
    expect(within(expenses).getByText('Courses')).toBeTruthy()
    expect(within(expenses).queryByText('Ancienne')).toBeNull()
    const archived = screen.getByRole('list', { name: 'Catégories archivées' })
    expect(within(archived).getByText('Ancienne')).toBeTruthy()
    expect(screen.queryByText('Salaire')).toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Revenus' }))
    const income = screen.getByRole('list', { name: 'Revenus' })
    expect(within(income).getByText('Salaire')).toBeTruthy()
    expect(screen.queryByText('Courses')).toBeNull()
    expect(screen.queryByText('Archivées')).toBeNull()
  })

  it('edits the name, colour and icon in one panel, saved at once', async () => {
    const user = userEvent.setup()
    const { invalidate } = renderPage()

    await user.click(await screen.findByRole('button', { name: 'Courses' }))
    const name = await screen.findByRole('textbox', { name: 'Nom' })
    await user.clear(name)
    await user.type(name, 'Supermarché')
    await user.click(line('Couleur', 'Bleu'))
    // A swatch is taken at once, and the form is back.
    await user.click(screen.getByRole('radio', { name: 'Violet' }))
    expect(line('Couleur', 'Violet')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Icône : Caddie' }))
    await user.type(await screen.findByRole('searchbox'), 'cafe')
    expect(
      screen.queryByRole('button', { name: 'Caddie' }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Café' }))
    expect(api.categoriesControllerUpdate).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.categoriesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'c1' },
          body: { name: 'Supermarché', color: '#6250d6', icon: 'coffee' },
        }),
      ),
    )
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith())
  })

  it('takes a free colour on the wheel, in the same panel (#1519)', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Courses' }))
    await screen.findByRole('textbox', { name: 'Nom' })
    await user.click(line('Couleur', 'Bleu'))
    const free = screen.getByRole('radio', { name: 'Autre couleur' })
    expect(free).not.toBeChecked()

    // ‹ leaves the colour as it was, back on the swatches, then on the form.
    await user.click(free)
    screen.getByRole('slider', { name: 'Couleur' }).focus()
    await user.keyboard('{ArrowRight}')
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    expect(screen.getByRole('radio', { name: 'Bleu' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await user.click(line('Couleur', 'Bleu'))

    await user.click(screen.getByRole('radio', { name: 'Autre couleur' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    const wheel = screen.getByRole('slider', { name: 'Couleur' })
    expect(wheel).toHaveAttribute('aria-valuetext', 'Bleu')
    wheel.focus()
    await user.keyboard('{PageUp}{PageUp}')
    expect(wheel).toHaveAttribute('aria-valuetext', 'Violet')
    await user.click(screen.getByRole('radio', { name: 'Foncé' }))
    await user.click(screen.getByRole('button', { name: 'Choisir' }))
    await user.click(line('Couleur', 'Violet'))
    expect(screen.getByRole('radio', { name: 'Autre couleur' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    const { hue } = wheelSpot('#2a78d6')
    await waitFor(() =>
      expect(api.categoriesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { color: wheelColor({ hue: hue + 60, tone: 4 }) },
        }),
      ),
    )
  })

  it('saves nothing when nothing changed', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Courses' }))
    await user.click(await screen.findByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(api.categoriesControllerUpdate).not.toHaveBeenCalled()
  })

  it('locks the type of a category in use, not of an unused one', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Courses' }))
    expect(await screen.findByLabelText('Type')).toHaveTextContent('Dépense')
    expect(
      screen.queryByRole('button', { name: /^Type/ }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    api.categoriesControllerUsage.mockImplementation(() =>
      ok({ transactions: 0, rules: 2, budgets: 0, recurringItems: 0 }),
    )
    await user.click(await screen.findByRole('button', { name: 'Restaurants' }))
    await user.click(await screen.findByRole('button', { name: /^Type/ }))
    expect(screen.getByRole('radio', { name: 'Dépense' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Revenu' }))
    expect(line('Type', 'Revenu')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.categoriesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ body: { kind: 'income' } }),
      ),
    )
  })

  it.each([
    ['Courses', 'Archiver', 'c1', true],
    ['Ancienne', 'Restaurer', 'c4', false],
  ])('%s: %s from its panel', async (name, key, id, archived) => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name }))
    await user.click(await screen.findByRole('button', { name: key }))

    await waitFor(() =>
      expect(api.categoriesControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id }, body: { archived } }),
      ),
    )
  })

  it('adds a category with a kind, a colour and an icon', async () => {
    const user = userEvent.setup()
    api.categoriesControllerCreate.mockImplementation(() =>
      ok(category('c9', 'Vélo', 'income'), 201),
    )
    renderPage()

    await user.click(await screen.findByRole('radio', { name: 'Revenus' }))
    await user.click(
      screen.getByRole('button', {
        name: 'Ajouter une catégorie, Revenus',
      }),
    )
    await user.type(screen.getByRole('textbox', { name: 'Nom' }), ' Vélo ')
    // Added from « Revenus »: the panel opens on that type.
    expect(line('Type', 'Revenu')).toBeVisible()
    await user.click(line('Couleur', 'Bleu'))
    await user.click(screen.getByRole('radio', { name: 'Vert' }))
    await user.click(screen.getByRole('button', { name: /^Icône/ }))
    await user.click(await screen.findByRole('button', { name: 'Vélo' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    await waitFor(() =>
      expect(api.categoriesControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            name: 'Vélo',
            kind: 'income',
            color: '#15803d',
            icon: 'bike',
          },
        }),
      ),
    )
    expect(toast.success).toHaveBeenCalledWith('Catégorie ajoutée · Vélo')
  })

  it('requires a target of the same kind to delete a category in use', async () => {
    const user = userEvent.setup()
    api.categoriesControllerUsage.mockImplementation(() =>
      ok({ transactions: 12, rules: 1, budgets: 0, recurringItems: 0 }),
    )
    api.categoriesControllerRemove.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        response: new Response(null, { status: 204 }),
      }),
    )
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Courses' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer' }))
    const dialog = await screen.findByRole('dialog', {
      name: /^Où vont ses opérations/,
    })
    expect(within(dialog).getByText('12')).toBeInTheDocument()
    const confirm = within(dialog).getByRole('button', { name: 'Supprimer' })
    expect((confirm as HTMLButtonElement).disabled).toBe(true)

    // Same kind, not itself, not archived.
    await user.click(
      within(dialog).getByRole('button', { name: 'Déplacer vers : Choisir' }),
    )
    const list = await screen.findByRole('radiogroup', { name: 'Catégorie' })
    expect(
      within(list)
        .getAllByRole('radio')
        .map((option) => option.textContent),
    ).toEqual(['Restaurants'])
    // No tiles: one kind.
    expect(
      screen.queryByRole('radiogroup', { name: 'Type' }),
    ).not.toBeInTheDocument()
    await pickCategory(user, 'Restaurants')
    await user.click(confirm)

    await waitFor(() =>
      expect(api.categoriesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'c1' },
          query: { reassignTo: 'c2' },
        }),
      ),
    )
  })

  it('deletes an unused category without asking for a target', async () => {
    const user = userEvent.setup()
    api.categoriesControllerUsage.mockImplementation(() =>
      ok({ transactions: 0, rules: 0, budgets: 0, recurringItems: 0 }),
    )
    api.categoriesControllerRemove.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        response: new Response(null, { status: 204 }),
      }),
    )
    renderPage()

    await user.click(await screen.findByRole('radio', { name: 'Revenus' }))
    await user.click(await screen.findByRole('button', { name: 'Salaire' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer' }))
    const dialog = await screen.findByRole('dialog', { name: /^Supprimer/ })
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    await waitFor(() =>
      expect(api.categoriesControllerRemove).toHaveBeenCalledWith({
        path: { id: 'c3' },
        throwOnError: false,
      }),
    )
  })
})
