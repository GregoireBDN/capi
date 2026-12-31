import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_RETENTION_MONTHS,
  PRIVACY_CARDS,
  PRIVACY_WORDS,
} from '@capi/shared/privacy'
import { AI_WORDS, AssistantOff } from '#/test/assistant-off'
import { PrivacyCards } from './PrivacyCards'
import { PrivacyFactRows } from './PrivacyFactRows'

const theCards = () => screen.getByRole('list', { name: 'Qui voit ton argent' })

/** jsdom lays nothing out: cards of 320px in a row of 390px. */
function layOut() {
  const of = (name: string, value: (el: HTMLElement) => number) =>
    vi
      .spyOn(HTMLElement.prototype, name as 'offsetLeft', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return value(this)
      })
  of('offsetWidth', () => 320)
  of('offsetLeft', (el) =>
    el.tagName === 'LI'
      ? Array.from(el.parentElement!.children).indexOf(el) * 332
      : 0,
  )
  const list = Element.prototype
  vi.spyOn(list, 'clientWidth', 'get').mockReturnValue(390)
  vi.spyOn(list, 'scrollWidth', 'get').mockReturnValue(6 * 332)
}

afterEach(() => vi.restoreAllMocks())

describe('PrivacyCards (#1855)', () => {
  it('says one idea a card, and who could read the data', () => {
    render(<PrivacyCards />)
    const cards = within(theCards()).getAllByRole('listitem')
    expect(cards).toHaveLength(PRIVACY_CARDS.length)
    PRIVACY_CARDS.forEach(({ title, line }, index) => {
      expect(cards[index]).toHaveTextContent(title.replace(/\s/g, ' '))
      expect(cards[index]).toHaveTextContent(line.replace(/\u00a0/g, ' '))
    })
    expect(theCards()).toHaveTextContent(/Chaque fois est notée/)
    expect(theCards()).toHaveTextContent(`en ${BACKUP_RETENTION_MONTHS} mois`)
  })

  it('says nothing of an assistant while « Assistant IA » is off (#1053)', () => {
    render(
      <AssistantOff>
        <PrivacyCards />
      </AssistantOff>,
    )
    expect(within(theCards()).getAllByRole('listitem')).toHaveLength(
      PRIVACY_CARDS.length - 1,
    )
    expect(theCards().textContent).not.toMatch(AI_WORDS)
  })

  it('draws a card as it is reached, and turns to the next one', () => {
    layOut()
    const scrollBy = vi.fn()
    Element.prototype.scrollBy = scrollBy
    render(<PrivacyCards />)
    const drawn = () =>
      theCards().querySelectorAll('li:has(.privacy-part-seen)')
    expect(drawn()).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: 'Carte suivante' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Carte suivante' }))
    expect(scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ left: 332 }),
    )
    theCards().scrollLeft = 332
    fireEvent.scroll(theCards())
    expect(drawn()).toHaveLength(2)
  })
})

describe('PrivacyFactRows (#670)', () => {
  it('shows the six facts, a few words each', () => {
    render(<PrivacyFactRows />)
    const rows = screen.getAllByRole('listitem')
    PRIVACY_WORDS.forEach(({ title, brief }, index) => {
      expect(rows[index]).toHaveTextContent(title)
      expect(rows[index]).toHaveTextContent(brief)
    })
  })
})
