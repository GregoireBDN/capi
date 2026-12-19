import { Sheet, SheetBar, SheetContent } from '@capi/ui'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

function Panel({ side, step }: { side: 'screen' | 'center'; step: number }) {
  const [open, setOpen] = useState(true)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side={side} aria-describedby={undefined}>
        <SheetBar title="Ajouter une dépense" />
        <div key={step} data-sheet-scroll data-testid="body">
          Étape {step}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function bar() {
  return document.querySelector('[data-slot=sheet-bar]')
}

function scrollBody(top: number) {
  const body = screen.getByTestId('body')
  body.scrollTop = top
  fireEvent.scroll(body)
}

describe('full-screen panel bar (#1212, « B · Fondu + trait »)', () => {
  it('draws its line only while the content is scrolled under it', () => {
    render(<Panel side="screen" step={1} />)
    expect(bar()).not.toHaveAttribute('data-scrolled')
    scrollBody(120)
    expect(bar()).toHaveAttribute('data-scrolled')
    scrollBody(0)
    expect(bar()).not.toHaveAttribute('data-scrolled')
  })

  it('drops the line when the next step replaces the body', async () => {
    const { rerender } = render(<Panel side="screen" step={1} />)
    scrollBody(120)
    expect(bar()).toHaveAttribute('data-scrolled')
    rerender(<Panel side="screen" step={2} />)
    await screen.findByText('Étape 2')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(bar()).not.toHaveAttribute('data-scrolled')
  })

  it('leaves a modal alone', () => {
    render(<Panel side="center" step={1} />)
    scrollBody(120)
    expect(bar()).not.toHaveAttribute('data-scrolled')
  })
})
