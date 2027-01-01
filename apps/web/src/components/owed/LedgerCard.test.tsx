import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
    <QueryClientProvider client={new QueryClient()}>
      <LedgerCard
        data={person(items)}
        onOpen={vi.fn()}
        onOpenPending={vi.fn()}
      />
    </QueryClientProvider>,
  )
}

const rows = () =>
  screen
    .getAllByRole('listitem')
    .map((row) => row.textContent.replace(/\s/g, ' '))
const month = () => screen.getByRole('button', { name: /, choisir un mois/ })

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

  it('opens on the newest month, what was left before it as its last row', () => {
    show([
      expense('Courses', '2026-12-04', 3000),
      expense('Restaurant', '2026-10-12', 2000),
    ])

    expect(month()).toHaveAccessibleName('Décembre, choisir un mois')
    expect(rows()).toEqual(['Courses4 déc.30 €', 'ResteOctobre20 €'])
  })

  it('goes back to the first month, which has no start', async () => {
    show([
      expense('Courses', '2026-12-04', 3000),
      expense('Restaurant', '2026-10-12', 2000),
    ])

    // Only the months with a flow can be picked.
    await userEvent.click(month())
    expect(screen.getByRole('button', { name: 'Novembre 2026' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /^Octobre 2026/ }))

    expect(month()).toHaveAccessibleName('Octobre, choisir un mois')
    expect(rows()).toEqual(['Restaurant12 oct.20 €'])
  })

  it('turns to the month what was left comes from', async () => {
    show([
      expense('Courses', '2026-12-04', 3000),
      expense('Restaurant', '2026-10-12', 2000),
    ])
    await userEvent.click(screen.getByRole('button', { name: /Reste/ }))
    expect(month()).toHaveAccessibleName('Octobre, choisir un mois')
  })

  it('says its only month without a key', () => {
    show([expense('Courses', '2026-12-04', 3000)])

    expect(screen.getByText('Décembre')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /choisir un mois/ })).toBeNull()
  })
})
