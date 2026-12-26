import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportDetailDto } from '#/api'
import {
  nextOfRun,
  resetImportRun,
  startSync,
  statementStep,
  useImportRun,
} from './import-run'
import { SyncSummaryPage } from './SyncSummaryPage'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('#/components/app-shell', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}))

const read = (id: string) => ({ id }) as ImportDetailDto
const AFTER = {
  unchanged: ['Livret A'],
  placements: [{ name: 'Ledger', valueCents: 470_040, deltaCents: 12_480 }],
}

function Step() {
  const step = statementStep(useImportRun())
  return <output>{step && `${step.at}/${step.total}`}</output>
}

describe('a read of everything, in steps', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetImportRun()
  })

  it('counts a step per statement, then one for what is unchanged and one for the placements', () => {
    startSync([read('a'), read('b')], AFTER)
    render(<Step />)
    expect(screen.getByRole('status')).toHaveTextContent('1/4')
  })

  it('moves on with the statements', () => {
    startSync([read('a'), read('b')], AFTER)
    expect(nextOfRun()).toEqual(read('b'))
    render(<Step />)
    expect(screen.getByRole('status')).toHaveTextContent('2/4')
  })

  it('shows what had nothing new, then how the placements moved, then goes home', async () => {
    startSync([read('a')], AFTER)
    render(<SyncSummaryPage />)
    expect(screen.getByRole('heading')).toHaveTextContent('Rien de nouveau')
    expect(screen.getByText('Livret A')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Étape 2 sur 3' })).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(screen.getByRole('heading')).toHaveTextContent('Placements')
    expect(screen.getByText('Ledger')).toBeVisible()
    expect(screen.getAllByText(/\+125/)).not.toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Terminé' }))
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/dashboard' }),
    )
  })

  it('leaves out a step with nothing to show', () => {
    startSync([], { unchanged: [], placements: AFTER.placements })
    render(<SyncSummaryPage />)
    expect(screen.getByRole('heading')).toHaveTextContent('Placements')
    expect(screen.getByRole('button', { name: 'Terminé' })).toBeVisible()
  })

  it('goes back to the dashboard when nothing is under way (a reload)', () => {
    render(<SyncSummaryPage />)
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/dashboard' }),
    )
  })
})
