import { SheetBar } from '@capi/ui'
import { render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StepFrame, StepFrameBody } from './step-frame'

/** Emulates a phone (below md) for `useIsMobile`, or a wide screen. */
function emulatePhone(phone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

function Editor({ focusOnPhone = false }: { focusOnPhone?: boolean }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  return (
    <StepFrame
      open
      onOpenChange={() => {}}
      focus={() => headingRef.current?.focus()}
      focusOnPhone={focusOnPhone}
    >
      <SheetBar title="Nouvelle enveloppe" description="Étape 1 sur 3" />
      <StepFrameBody title="Pour quoi ?" headingRef={headingRef}>
        <input aria-label="Nom" />
      </StepFrameBody>
    </StepFrame>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('frame of a stepped editor (#1237)', () => {
  it('is a centred dialog of steady height on a computer, its question focused', async () => {
    emulatePhone(false)
    render(<Editor />)
    const heading = await screen.findByRole('heading', { name: 'Pour quoi ?' })
    expect(heading).toHaveFocus()
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('data-slot', 'step-frame-dialog')
    expect(dialog.className).toContain('h-[min(40rem,calc(100svh-2rem))]')
    expect(heading.closest('[data-sheet-scroll]')).not.toBeNull()
  })

  it('takes the whole screen on a phone, the panel itself focused', async () => {
    emulatePhone(true)
    render(<Editor />)
    const heading = await screen.findByRole('heading', { name: 'Pour quoi ?' })
    const panel = screen.getByRole('dialog')
    expect(panel).toHaveAttribute('data-side', 'screen')
    expect(heading).not.toHaveFocus()
  })

  it('focuses its question on a phone too when asked', async () => {
    emulatePhone(true)
    render(<Editor focusOnPhone />)
    const heading = await screen.findByRole('heading', { name: 'Pour quoi ?' })
    expect(heading).toHaveFocus()
  })
})
