import { namesIn } from '@capi/shared/covered-text'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { afterEach, describe, expect, it } from 'vitest'
import { coverCopy, whatIsShown } from './page-picture'

/** A copy of a page, synthetic figures and names only. */
function copyOf(html: string): HTMLElement {
  const copy = document.createElement('div')
  copy.innerHTML = html
  coverCopy(copy, namesIn([{ merchant: 'Épicerie fictive' }]))
  return copy
}

describe('coverCopy (#1686)', () => {
  it('covers amounts and names, keeps Capi’s words', () => {
    const copy = copyOf(
      '<h1>Budget</h1><p>Épicerie fictive</p><b>42,50 €</b><svg><text>1 234</text></svg>',
    )
    expect(copy.textContent).toBe(`Budget${HIDDEN_AMOUNT.repeat(3)}`)
  })

  it('covers a code or a key whole, its letters too', () => {
    const copy = copyOf('<p data-secret><i>KFWP</i><i>A7QX</i></p>')
    expect(copy.textContent).toBe(HIDDEN_AMOUNT.repeat(2))
  })

  it('does not tell money in by its colour', () => {
    const copy = copyOf(
      '<p class="text-chart-delta-good" style="color: green"><b style="color: green">+42,50 €</b></p><i class="text-chart-delta-good" style="color: green">Reçu</i>',
    )
    const colours = ['p', 'b', 'i'].map(
      (tag) => copy.querySelector<HTMLElement>(tag)?.style.color,
    )
    expect(colours).toEqual(['inherit', 'inherit', 'green'])
  })

  it('empties what was typed', () => {
    const copy = copyOf('<input value="secret"><textarea>secret</textarea>')
    expect(copy.innerHTML).not.toContain('secret')
  })

  it('keeps Capi’s own pictures, covers any other', () => {
    const copy = copyOf(
      '<img src="/brand/capi-mark.svg"><img src="/brands/shop.svg"><img src="data:image/png;base64,ZmFjZQ" srcset="/face.png 2x">',
    )
    const sources = [...copy.querySelectorAll('img')].map((img) => img.src)
    expect(sources[0]).toMatch(/capi-mark\.svg$/)
    expect(sources.slice(1).join()).not.toMatch(/shop|ZmFjZQ/)
    expect(copy.innerHTML).not.toContain('srcset')
  })
})

describe('whatIsShown (#1845)', () => {
  const SHELL = '<div id="app"><main data-app-shell></main></div>'
  const TAB = '<div data-over-panels></div>'
  const panel = (state: string) =>
    `<section role="dialog" data-state="${state}"></section>`
  afterEach(() => void (document.body.innerHTML = ''))

  it('is the shell alone while nothing is over it', () => {
    document.body.innerHTML = SHELL + panel('closed') + TAB
    expect(whatIsShown().page).toHaveAttribute('data-app-shell')
  })

  it('is everything once a panel is open, but for the tab', () => {
    document.body.innerHTML = SHELL + panel('open') + TAB
    const { page, layers } = whatIsShown()
    expect(page).toBe(document.body)
    expect([...layers].map(({ tagName }) => tagName)).toEqual([
      'DIV',
      'SECTION',
    ])
    expect([...layers].some((one) => one.matches('[data-over-panels]'))).toBe(
      false,
    )
  })

  it('is the whole body on a screen without the shell', () => {
    document.body.innerHTML = '<main></main>'
    expect(whatIsShown().page).toBe(document.body)
  })
})
