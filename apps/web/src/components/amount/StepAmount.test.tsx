import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { StepAmount } from './StepAmount'

function Budget({ start }: { start: string }) {
  const [value, setValue] = useState(start)
  return (
    <StepAmount
      id="budget"
      label="Budget"
      value={value}
      onChange={setValue}
      stepCents={1_000}
    />
  )
}

const less = () => screen.getByRole('button', { name: /^Moins 10/ })
const more = () => screen.getByRole('button', { name: /^Plus 10/ })

describe('StepAmount (#1691)', () => {
  it('says the step on each key and moves the figure by it', async () => {
    const user = userEvent.setup()
    render(<Budget start="25,50" />)
    expect(less()).toHaveTextContent(/^−10\s€$/)
    expect(more()).toHaveTextContent(/^\+10\s€$/)
    await user.click(more())
    expect(screen.getByLabelText('Budget')).toHaveValue('35,50')
  })

  it('stops at zero, never below', async () => {
    const user = userEvent.setup()
    render(<Budget start="4" />)
    await user.click(less())
    expect(screen.getByLabelText('Budget')).toHaveValue('0')
    expect(less()).toBeDisabled()
    expect(more()).toBeEnabled()
  })
})
