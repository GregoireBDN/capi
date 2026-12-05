import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DatabaseAccessesView } from './DatabaseAccesses'

describe('DatabaseAccessesView (#743)', () => {
  it('lists each direct access with its date, never more', () => {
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
    const list = screen.getByRole('list', { name: 'Transparence' })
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
    expect(screen.getByText('Aucun accès direct')).toBeVisible()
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
