import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DatabaseAccessesView } from './DatabaseAccesses'

describe('DatabaseAccessesView (#743)', () => {
  it('counts the accesses, then lists each with its date, never more', () => {
    render(
      <DatabaseAccessesView
        data={{
          recorded: true,
          months: 12,
          accesses: [
            { at: '2026-12-04T14:02:00.000Z', kind: 'dump' },
            { at: '2026-11-30T08:15:00.000Z', kind: 'direct' },
          ],
        }}
      />,
    )
    const row = screen.getByRole('button', { name: /Accès de Capi/ })
    expect(row).toHaveTextContent('2 en un an')
    fireEvent.click(row)
    const list = screen.getByRole('list', { name: 'Accès de Capi' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Copie de la base')
    // Europe/Paris: 15:02 on 4 December.
    expect(rows[0]).toHaveTextContent(/4 déc\. 2026.*15:02/)
    expect(rows[1]).toHaveTextContent('Accès direct')
  })

  it('says when nobody opened the database', () => {
    render(
      <DatabaseAccessesView
        data={{ recorded: true, months: 12, accesses: [] }}
      />,
    )
    const row = screen.getByRole('button', { name: /Accès de Capi/ })
    expect(row).toHaveTextContent('Aucun')
    fireEvent.click(row)
    expect(screen.getByText('Aucun accès en un an')).toBeVisible()
  })

  it('shows nothing where the server does not record them', () => {
    const { container } = render(
      <DatabaseAccessesView
        data={{ recorded: false, months: 12, accesses: [] }}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
