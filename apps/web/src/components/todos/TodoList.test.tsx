import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { formatWholeEuros } from '@capi/shared/money'
import type { Todo } from '@capi/shared/todos'
import { TodoList } from './TodoList'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string | boolean>
    children: ReactNode
  }) => {
    const query = search
      ? new URLSearchParams(
          Object.entries(search).map(([key, value]) => [key, String(value)]),
        ).toString()
      : ''
    return (
      <a href={query ? `${to}?${query}` : to} {...props}>
        {children}
      </a>
    )
  },
}))

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const euros = (cents: number) => formatWholeEuros(cents).replace(/\s/g, ' ')

/** As `GET /dashboard/todos` computes them (#532), synthetic. */
const TODOS: Todo[] = [
  { kind: 'import', dataUntil: '2026-11-11', ageDays: 10 },
  { kind: 'close', month: '2026-10', missing: 1 },
  { kind: 'budget', month: '2026-11' },
  { kind: 'review', count: 7 },
  { kind: 'capture', count: 3 },
  { kind: 'repayment', count: 1, contactName: 'Camille', amountCents: 2_400 },
  {
    kind: 'renewal',
    id: '30000000-0000-4000-8000-000000000002',
    name: 'Antivirus test',
    renewalDate: '2026-12-02',
  },
  { kind: 'subscriptions', count: 1 },
  { kind: 'values', count: 1 },
] as Todo[]

describe('TodoList (#949)', () => {
  it('asks to renew a bank connection, on Relevés (#1315)', () => {
    const consent = {
      kind: 'bank_consent',
      name: 'Banque fictive',
      endsOn: '2026-11-26',
    } as const
    render(
      <TodoList
        today="2026-11-21"
        todos={[
          { ...consent, id: 'a', ended: false },
          { ...consent, id: 'b', ended: true },
        ]}
      />,
    )
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.textContent.replace(/\s/g, ' '))).toEqual([
      'Banque fictiveJusqu’au 26 nov.',
      'Banque fictiveÀ renouveler',
    ])
    expect(links[0].getAttribute('href')).toBe('/import')
  })

  it('puts the documents left in « La suite » first (#1648)', () => {
    render(
      <TodoList
        today="2026-11-21"
        todos={[{ kind: 'review', count: 7 }]}
        documents={[
          {
            to: '/import/next',
            line: {
              key: 'next',
              tone: 'primary',
              title: 'Documents à finir',
              count: 2,
            },
          },
        ]}
      />,
    )
    const [first, second] = screen.getAllByRole('link')
    expect(first).toHaveTextContent('Documents à finir2')
    expect(first).toHaveAttribute('href', '/import/next')
    expect(second).toHaveTextContent('Opérations à revoir7')
  })

  it('lists every task in the API’s order, one card each, opening its page', () => {
    render(<TodoList todos={TODOS} today="2026-11-21" />)
    const list = screen.getByRole('list', { name: 'À faire' })
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.textContent.replace(/\s/g, ' '))).toEqual([
      'Importer un relevé11 nov.',
      'Clôturer octobre',
      'Budget de novembre',
      'Opérations à revoir7, Opérations à revoir',
      'À confirmer3, À confirmer',
      `Remboursement de Camille${euros(2_400)}`,
      'Antivirus test2 déc.',
      'Abonnements détectés1, Abonnements détectés',
      'Valeur des placements1, Valeur des placements',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/import',
      '/month-review?month=2026-10',
      '/budget',
      '/transactions?review=true&month=all',
      '/to-confirm',
      '/transactions?review=true&month=all',
      '/subscriptions',
      '/subscriptions',
      '/accounts',
    ])
  })

  it('shows nothing when all is done', () => {
    const { container } = render(<TodoList todos={[]} today="2026-11-21" />)
    expect(container).toBeEmptyDOMElement()
  })
})
