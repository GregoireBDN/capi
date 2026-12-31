import { beforeEach, describe, expect, it } from 'vitest'
import { foldProgress, FoldScrub } from './fold-scrub'

describe('foldProgress', () => {
  it('goes from whole to folded over the height the header loses', () => {
    expect(foldProgress(0, 65)).toBe(0)
    expect(foldProgress(26, 65)).toBeCloseTo(0.4)
    expect(foldProgress(65, 65)).toBe(1)
    expect(foldProgress(900, 65)).toBe(1)
  })

  it('stays whole when there is nothing to lose, or above the top', () => {
    expect(foldProgress(40, 0)).toBe(0)
    expect(foldProgress(-12, 65)).toBe(0)
  })
})

describe('FoldScrub', () => {
  let shell: HTMLElement
  let header: HTMLElement
  let title: HTMLElement
  let month: HTMLElement
  let scrub: FoldScrub

  /** jsdom lays nothing out: 116px whole, 51px folded. */
  function box(el: HTMLElement, whole: DOMRect, folded: DOMRect) {
    el.getBoundingClientRect = () =>
      header.hasAttribute('data-folded') ? folded : whole
  }

  beforeEach(() => {
    shell = document.createElement('div')
    shell.innerHTML =
      '<header><div><h1 data-head-part>Opérations</h1><p data-head-part="hops">Décembre</p></div></header>'
    header = shell.querySelector('header')!
    const bar = header.querySelector('div')!
    title = shell.querySelector('h1')!
    month = shell.querySelector('p')!
    Object.defineProperty(bar, 'offsetHeight', { get: () => 116 })
    box(bar, new DOMRect(0, 0, 800, 116), new DOMRect(0, 0, 800, 51))
    box(title, new DOMRect(80, 30, 200, 44), new DOMRect(50, 10, 150, 33))
    box(month, new DOMRect(80, 74, 160, 26), new DOMRect(560, 12, 160, 26))
    scrub = new FoldScrub(header, bar, shell)
  })

  it('loses exactly the height the page has scrolled', () => {
    scrub.to(26)
    expect(shell.style.getPropertyValue('--fold')).toBe('0.4000')
    expect(shell.style.getPropertyValue('--fold-band')).toBe('90.00px')
    expect(title.style.transform).not.toBe('')
  })

  it('leaves its parts at their own place once folded', () => {
    scrub.to(400)
    expect(header).toHaveAttribute('data-folded')
    expect(shell.style.getPropertyValue('--fold-band')).toBe('51.00px')
    expect(title.style.transform).toBe('')
    expect(month.style.transform).toBe('')
  })

  it('keeps the month under the title, then moves it to the end of the line', () => {
    scrub.to(10)
    expect(month.style.transform).toContain('translate(-')
    scrub.to(40)
    expect(month.style.transform).toBe('')
    expect(title.style.transform).not.toBe('')
  })

  it('is whole again, with nothing left behind, at the top', () => {
    scrub.to(400)
    scrub.to(0)
    expect(header).not.toHaveAttribute('data-folded')
    expect(shell).not.toHaveAttribute('data-page-folded')
    expect(shell.style.getPropertyValue('--fold')).toBe('')
    expect(title.style.transform).toBe('')
  })

  it('on a phone, keeps the month under the title all the way', () => {
    scrub.phone = true
    scrub.to(40)
    expect(header).toHaveAttribute('data-folded', '')
    expect(month.style.transform).not.toBe('')
    expect(title.style.transform).not.toBe('')
    scrub.to(400)
    expect(header).toHaveAttribute('data-folded', 'done')
    expect(shell).toHaveAttribute('data-page-folded', 'done')
    expect(month.style.transform).toBe('')
  })

  it('on a phone, stays whole on a page too short to fold it', () => {
    scrub.phone = true
    scrub.to(30, 30)
    expect(header).not.toHaveAttribute('data-folded')
    expect(shell).not.toHaveAttribute('data-page-folded')
  })

  it('says where a page let go half way goes', () => {
    expect(scrub.rest()).toBeNull()
    scrub.to(20)
    expect(scrub.rest()).toBe(0)
    scrub.to(40)
    expect(scrub.rest()).toBe(65)
    scrub.to(400)
    expect(scrub.rest()).toBeNull()
  })
})
