import { Sheet, SheetBar, SheetContent, SheetDescription } from '@capi/ui'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

function Panel({ side }: { side: 'bottom' | 'center' }) {
  const [open, setOpen] = useState(true)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side={side}>
        <SheetBar title="Courses" />
        <SheetDescription>Ce que vous voulez faire.</SheetDescription>
      </SheetContent>
    </Sheet>
  )
}

describe('bottom sheet grabber (#1165)', () => {
  it('has a grabber and no ✕: one « Fermer », which closes it', async () => {
    const user = userEvent.setup()
    render(<Panel side="bottom" />)
    const close = screen.getByRole('button', { name: 'Fermer' })
    expect(close).toHaveAttribute('data-slot', 'sheet-grabber')
    await user.click(close)
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('still closes with Escape', async () => {
    const user = userEvent.setup()
    render(<Panel side="bottom" />)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('keeps the ✕ on a modal', () => {
    render(<Panel side="center" />)
    const close = screen.getByRole('button', { name: 'Fermer' })
    expect(close).not.toHaveAttribute('data-slot', 'sheet-grabber')
  })
})
