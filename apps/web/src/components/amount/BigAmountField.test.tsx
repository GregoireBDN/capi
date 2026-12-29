import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { AmountSign } from '@capi/shared/amounts'
import { BigAmountField } from './BigAmountField'

function Signed() {
  const [amount, setAmount] = useState('')
  const [sign, setSign] = useState<AmountSign>('in')
  return (
    <BigAmountField
      id="balance"
      label="Solde"
      value={amount}
      onValueChange={(next, typed) => {
        setAmount(next)
        if (typed) setSign(typed)
      }}
      sign={sign}
      onSignChange={setSign}
    />
  )
}

function Plain({ exact }: { exact?: boolean }) {
  const [amount, setAmount] = useState('')
  return (
    <BigAmountField
      id="amount"
      label="Montant"
      value={amount}
      onValueChange={setAmount}
      exact={exact}
    />
  )
}

describe('BigAmountField', () => {
  it('turns below zero with its key, or with a typed minus (#1556)', async () => {
    const user = userEvent.setup()
    render(<Signed />)
    const key = screen.getByRole('switch', { name: 'À découvert' })
    await user.click(key)
    expect(key).toBeChecked()
    // The switch is the sign: none is written beside it.
    expect(screen.queryByText('−')).toBeNull()
    await user.click(key)
    expect(key).not.toBeChecked()
    await user.click(screen.getByLabelText('Solde'))
    await user.paste('-12,50')
    expect(screen.getByLabelText('Solde')).toHaveValue('12,50')
    expect(key).toBeChecked()
  })

  it('has no sign and takes no minus by default', async () => {
    const user = userEvent.setup()
    render(<Plain />)
    expect(screen.queryByRole('button')).toBeNull()
    await user.click(screen.getByLabelText('Montant'))
    await user.paste('-12')
    expect(screen.getByLabelText('Montant')).toHaveValue('')
  })

  it('keeps every decimal of a price', async () => {
    const user = userEvent.setup()
    render(<Plain exact />)
    await user.type(screen.getByLabelText('Montant'), '1,23456')
    expect(screen.getByLabelText('Montant')).toHaveValue('1,23456')
  })
})
