import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EndedSection } from './EndedSection'
import { RecurringList } from './RecurringList'
import { SECTIONS } from './sections'
import { recurringItem } from './test-fixtures'

const ITEMS = [
  recurringItem({ id: 'item-1', name: 'Premier' }),
  recurringItem({ id: 'item-2', name: 'Milieu' }),
  recurringItem({ id: 'item-3', name: 'Dernier' }),
]

/**
 * Rows in their section's card, separated by space, never by a line (#291,
 * #510, #1878).
 */
function expectRows(list: HTMLElement) {
  expect(list.closest('.card-surface')).not.toBeNull()
  expect(list.className).not.toMatch(/\b(border|divide-y)\b/)
  const buttons = within(list).getAllByRole('button')
  expect(buttons).toHaveLength(ITEMS.length)
  for (const button of buttons) {
    expect(button.className).not.toMatch(/\b(border|divide-y)\b/)
  }
}

describe('row lists of Abonnements (#291)', () => {
  it('separates the rows of a section by space only', () => {
    render(
      <RecurringList
        section={SECTIONS.subscription}
        items={ITEMS}
        today="2026-11-19"
        onEdit={vi.fn()}
      />,
    )
    expectRows(screen.getByRole('list'))
  })

  it('files a section’s rows under their category (#1878)', () => {
    const filed = (id: string, categoryName: string, yearly: number) =>
      recurringItem({
        id,
        name: id,
        categoryId: categoryName,
        categoryName,
        ownYearlyCostCents: yearly,
      })
    render(
      <RecurringList
        section={SECTIONS.subscription}
        items={[
          filed('Vidéo', 'Loisirs', 12_000),
          filed('Nuage', 'Numérique', 6_000),
          filed('Musique', 'Loisirs', 18_000),
        ]}
        today="2026-11-19"
        onEdit={vi.fn()}
      />,
    )
    const leisure = screen.getByRole('region', { name: 'Loisirs' })
    expect(leisure).toHaveTextContent(/^Loisirs25\s€ par mois/)
    expect(
      within(leisure)
        .getAllByRole('button')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Modifier Musique', 'Modifier Vidéo'])
    // One row alone: its amount is not written twice.
    expect(screen.getByRole('region', { name: 'Numérique' })).toHaveTextContent(
      /^NumériqueN/,
    )
  })

  it('does the same for the cancelled items', () => {
    render(
      <EndedSection
        items={ITEMS.map((item) => ({
          ...item,
          endedOn: '2026-10-01',
          ended: true,
        }))}
        dismissed={[]}
        today="2026-11-19"
        onEdit={vi.fn()}
      />,
    )
    expectRows(screen.getByRole('list'))
  })
})
