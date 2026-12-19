import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ContactOwedDto, ReceivableDto } from '#/api/types.gen'
import { RefundFigure } from './RefundMonth'
import { transferRecap } from './transfer-recap'

/** Synthetic data only. */
const item = (id: string, cents: number) =>
  ({
    id,
    label: id,
    bookingDate: '2026-12-05',
    amountCents: cents,
    leftCents: cents,
    repaidCents: 0,
    payments: [],
    category: null,
  }) as unknown as ReceivableDto
const recap = (theirs: number[], mine: number[]) =>
  transferRecap(
    {
      owedToMe: { open: theirs.map((c, i) => item(`t${i}`, c)), history: [] },
      iOwe: { open: mine.map((c, i) => item(`m${i}`, c)), history: [] },
    } as unknown as Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>,
    [],
    { ticks: new Set(), from: '2026-12-01' },
  )

/** Who pays whom, in the order drawn: the payer first. */
const faces = () =>
  [...document.querySelectorAll('[data-face]')].map((node) =>
    node.getAttribute('data-face'),
  )

describe('RefundFigure (#1213)', () => {
  it('names who pays whom and colours only what goes over', () => {
    render(<RefundFigure name="Camille" recap={recap([95000], [49200])} />)
    expect(
      screen.getByRole('region', { name: /^Camille vous doit 458,00\s€$/ }),
    ).toBeInTheDocument()
    expect(faces()).toEqual(['them', 'me'])
  })

  it('turns the other way when the owner owes more', () => {
    render(<RefundFigure name="Camille" recap={recap([30000], [51000])} />)
    expect(
      screen.getByRole('region', { name: /^Vous devez 210,00\s€ à Camille$/ }),
    ).toBeInTheDocument()
    expect(faces()).toEqual(['me', 'them'])
  })

  it('says « Quittes » when both sides are even, « rien » for an empty side', () => {
    const { unmount } = render(
      <RefundFigure name="Camille" recap={recap([40000], [40000])} />,
    )
    expect(screen.getByText('Quittes')).toBeInTheDocument()
    unmount()
    render(<RefundFigure name="Camille" recap={recap([12000], [])} />)
    expect(screen.getByText('rien')).toBeInTheDocument()
  })
})
