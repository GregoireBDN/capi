import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MoneySheet } from './money-sheet'

const TODAY = '2026-11-20'

function Harness({ onSubmit }: { onSubmit: () => void }) {
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(TODAY)
  const [line, setLine] = useState('a')
  return (
    <MoneySheet
      open
      onClose={vi.fn()}
      title="Ajouter un montant"
      description="Pour le test."
      badge={{ color: 'var(--chart-1)', children: 'AB' }}
      name="Compte test"
      gesture="Nouvelle valeur"
      facts={[
        { label: 'Le 31 oct.', value: '14 285 €' },
        { label: 'Gagné', value: '750 €', tone: 'good' },
      ]}
      amount={{
        label: 'Valeur',
        value: amount,
        onChange: setAmount,
        error: amount === '7' ? 'Montant invalide.' : undefined,
      }}
      day={{ value: day, onChange: setDay, today: TODAY }}
      lists={[
        {
          label: 'Ligne',
          choices: [
            { id: 'a', icon: null, label: 'Première' },
            { id: 'b', icon: null, label: 'Seconde' },
          ],
          value: line,
          onChange: setLine,
        },
      ]}
      loading={false}
      onSubmit={onSubmit}
    />
  )
}

describe('MoneySheet (#1631)', () => {
  it('says what it is and what is known on its card, the amount in it', () => {
    render(<Harness onSubmit={vi.fn()} />)
    // Read out, though the panel shows no title bar.
    const panel = screen.getByRole('dialog', { name: 'Ajouter un montant' })
    expect(within(panel).getByText('Compte test')).toBeInTheDocument()
    expect(within(panel).getByText('Nouvelle valeur')).toBeInTheDocument()
    expect(
      within(panel).getByText('Le 31 oct.').parentElement,
    ).toHaveTextContent('14 285 €')
    expect(within(panel).getByLabelText('Valeur')).toBeInTheDocument()
  })

  it('opens the day and the list in the same panel, keeping what is typed', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)
    await user.type(screen.getByLabelText('Valeur'), '14300')

    await user.click(screen.getByRole('button', { name: 'Jour Aujourd’hui' }))
    expect(screen.queryByLabelText('Valeur')).not.toBeInTheDocument()
    await user.click(
      screen
        .getByRole('dialog')
        .querySelector<HTMLElement>('[data-day="2026-11-02"] button')!,
    )
    expect(
      screen.getByRole('button', { name: 'Jour Lundi 2 nov.' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ligne Première' }))
    await user.click(screen.getByRole('radio', { name: 'Seconde' }))
    expect(
      screen.getByRole('button', { name: 'Ligne Seconde' }),
    ).toBeInTheDocument()

    expect(screen.getByLabelText('Valeur')).toHaveValue('14\u202f300')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('puts a wrong amount in place of what is known, and saves nothing', async () => {
    const user = userEvent.setup()
    render(<Harness onSubmit={vi.fn()} />)
    await user.type(screen.getByLabelText('Valeur'), '7')
    expect(screen.getByText('Montant invalide.')).toBeInTheDocument()
    expect(screen.queryByText('Gagné')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })
})
