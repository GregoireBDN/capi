import { describe, expect, it } from 'vitest'
import { headLine } from './head-line'

const passed = { figure: { value: '14 285 €' }, description: 'Courtier' }

describe('headLine', () => {
  it('shows the figure passed beside the title', () => {
    const line = headLine(passed)
    expect(line.value).toBe('14 285 €')
    expect(line.marks['data-shows']).toBe('')
  })

  it('keeps an account’s amount on its page', () => {
    const line = headLine({ ...passed, noFigure: true })
    expect(line.value).toBeNull()
    expect(line.words).toBeNull()
    expect(line.marks['data-shows']).toBeUndefined()
    expect(line.marks['data-two-lines']).toBe('')
  })
})
