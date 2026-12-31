import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactOwedDto } from '#/api/types.gen'
import { LedgerCard } from './LedgerCard'

/** An open expense shared with a synthetic person. */
function expense(name: string, bookingDate: string, amountCents: number) {
  return {
    id: `id-${name}`,
    direction: 'owed_to_me',
    label: name,
    name,
    bookingDate,
    amountCents,
    leftCents: amountCents,
    state: 'open',
    forgivenCents: 0,
    forgivenAt: null,
    origin: 'share',
    payments: [],
  }
}

function person(items: ReturnType<typeof expense>[]): ContactOwedDto {
  return {
    contact: { id: 'c', name: 'Maelis' },
    expected: [],
    pendingClaims: [],
    owedToMe: { open: items, history: [] },
    iOwe: { open: [], history: [] },
  } as unknown as ContactOwedDto
}

function show(items: ReturnType<typeof expense>[]) {
  return render(
    <LedgerCard
      data={person(items)}
      onOpen={vi.fn()}
      onOpenPending={vi.fn()}
    />,
  )
}

const edges = () =>
  [...document.querySelectorAll('[data-slot="ledger-edge"]')].map((edge) =>
    edge.textContent.replace(/\s/g, ' '),
  )
const month = () =>
  document.querySelector('[data-slot="ledger-month"]')?.textContent

describe('LedgerCard, one month at a time', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-12-30T12:00:00Z'),
    })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens on the newest month, between its start and its end', () => {
    show([
      expense('Courses', '2026-12-04', 3000),
      expense('Restaurant', '2026-10-12', 2000),
    ])

    expect(month()).toBe('Décembre')
    expect(edges()).toEqual(['Au début du mois+20 €', 'À la fin du mois+50 €'])
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeDisabled()
  })

  it('goes back to the first month, which has no start', async () => {
    show([
      expense('Courses', '2026-12-04', 3000),
      expense('Restaurant', '2026-10-12', 2000),
    ])

    await userEvent.click(
      screen.getByRole('button', { name: 'Mois précédent' }),
    )

    expect(month()).toBe('Octobre')
    expect(edges()).toEqual(['À la fin du mois+20 €'])
    expect(
      screen.getByRole('button', { name: 'Mois précédent' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeEnabled()
  })
})
