import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { passedField, passedFigure, useHeadPassed } from './head-figure'
import { headLine, useLeaving } from './head-line'

/** jsdom lays nothing out: `bottoms` are where the marks end, in px. */
function page(marks: string, bottoms: number[]): HTMLElement {
  const scroller = document.createElement('div')
  scroller.id = 'app-scroll'
  scroller.innerHTML = marks
  scroller
    .querySelectorAll<HTMLElement>('[data-head-figure], [data-head-joins]')
    .forEach((el, index) => {
      el.getBoundingClientRect = () =>
        new DOMRect(0, bottoms[index] - 20, 100, 20)
    })
  document.body.append(scroller)
  return scroller
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

const LINE = 58
const TWO =
  '<b data-head-figure data-head-name="Liquidités">120 €</b>' +
  '<b data-head-figure data-head-name="Investissements">340 €</b>'

describe('passedFigure', () => {
  it('is none while the page’s figures are in sight', () => {
    expect(passedFigure(page(TWO, [200, 700]), LINE)).toBeNull()
  })

  it('is the last one gone under the line', () => {
    expect(passedFigure(page(TWO, [-300, 700]), LINE)).toEqual({
      value: '120 €',
      name: 'Liquidités',
      leads: false,
    })
    expect(passedFigure(page(TWO, [-800, 40]), LINE)?.name).toBe(
      'Investissements',
    )
  })

  it('reads a day’s name and net, and a day without one', () => {
    const days =
      '<h2 data-head-figure data-head-leads data-head-name="Lundi 28 déc." data-head-value="−46,20 €">Lundi 28</h2>' +
      '<h2 data-head-figure data-head-leads data-head-name="Dimanche 27 déc." data-head-value="">Dimanche 27</h2>'
    expect(passedFigure(page(days, [10, 300]), LINE)).toEqual({
      value: '−46,20 €',
      name: 'Lundi 28 déc.',
      leads: true,
    })
    document.body.innerHTML = ''
    expect(passedFigure(page(days, [-300, 10]), LINE)).toEqual({
      value: undefined,
      name: 'Dimanche 27 déc.',
      leads: true,
    })
  })
})

describe('passedField', () => {
  const ASK = '<button data-head-joins>Demander à Capi</button>'

  it('is so once the page’s own has gone under the line', () => {
    expect(passedField(page(ASK, [100]), LINE)).toBe(false)
    document.body.innerHTML = ''
    expect(passedField(page(ASK, [40]), LINE)).toBe(true)
  })

  it('is never so on a page without a field', () => {
    expect(passedField(page(TWO, [-300, 10]), LINE)).toBe(false)
  })
})

describe('useHeadPassed', () => {
  async function shown(folded: string | null, computer = false) {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      () => ({ matches: computer }) as MediaQueryList,
    )
    const scroller = page('<header><div></div></header>' + TWO, [10, 700])
    const header = scroller.querySelector('header')!
    const bar = header.querySelector('div')!
    bar.getBoundingClientRect = () => new DOMRect(0, 0, 390, LINE)
    if (folded !== null) header.setAttribute('data-folded', folded)
    const hook = renderHook(() =>
      useHeadPassed({ current: header }, { current: bar }),
    )
    const settled = () =>
      act(
        () => new Promise<void>((done) => requestAnimationFrame(() => done())),
      )
    await settled()
    return { hook, scroller, settled }
  }

  it('says nothing before the header is one line, nor on a computer', async () => {
    expect((await shown(null)).hook.result.current.figure).toBeNull()
    document.body.innerHTML = ''
    expect((await shown('')).hook.result.current.figure).toBeNull()
    document.body.innerHTML = ''
    expect((await shown('done', true)).hook.result.current.figure).toBeNull()
  })

  it('follows the figure when it changes under the reader', async () => {
    const { hook, scroller, settled } = await shown('done')
    expect(hook.result.current.figure?.value).toBe('120 €')
    scroller.querySelector('[data-head-figure]')!.textContent = '••• €'
    await settled()
    await settled()
    expect(hook.result.current.figure?.value).toBe('••• €')
  })
})

/** What the line says, and which of its marks are on. */
function said(from: Parameters<typeof headLine>[0]) {
  const { marks, ...line } = headLine(from)
  const on = new Map<string, string | undefined>(Object.entries(marks))
  return {
    ...line,
    on: [...on].flatMap(([name, value]) =>
      value === undefined ? [] : [name.replace('data-', '')],
    ),
  }
}

describe('headLine', () => {
  const figure = { value: '120 €', name: 'Liquidités', leads: false }
  const month = ['décembre 2026']

  it('keeps the month under the title, unless a day is being read', () => {
    expect(said({ figure, description: month })).toEqual({
      value: '120 €',
      words: null,
      on: ['two-lines', 'shows'],
    })
    const day = { value: '−46,20 €', name: 'Lundi 28 déc.', leads: true }
    expect(headLine({ figure: day, description: month }).words).toBe(
      'Lundi 28 déc.',
    )
  })

  it('gives the line to the page’s field, never to a figure too', () => {
    expect(said({ figure, field: true, description: 'Jeudi' })).toEqual({
      value: null,
      words: null,
      on: ['two-lines', 'shows', 'field'],
    })
  })

  it('names the figure on a page without a month', () => {
    expect(said({ figure, description: undefined })).toEqual({
      value: '120 €',
      words: 'Liquidités',
      on: ['two-lines', 'says', 'shows'],
    })
    expect(said({ figure: null, description: undefined })).toEqual({
      value: null,
      words: null,
      on: [],
    })
  })

  it('leaves the page’s own words where they are', () => {
    const line = said({ figure: null, description: 'Banque Démo' })
    expect(line).toEqual({ value: null, words: null, on: ['two-lines'] })
  })

  it('lets go of words that are the whole header’s only', () => {
    const line = said({ figure: null, description: 'Jeudi', atRest: true })
    expect(line).toEqual({ value: null, words: null, on: [] })
  })

  it('leaves the figure’s place to a group’s key', () => {
    const line = said({ figure, description: undefined, group: true })
    expect(line).toEqual({
      value: null,
      words: null,
      on: ['group'],
    })
  })
})

describe('useLeaving', () => {
  it('keeps the last figure while it leaves', () => {
    vi.useFakeTimers()
    const shown: { value: string | null } = { value: '120 €' }
    const hook = renderHook(({ value }) => useLeaving(value), {
      initialProps: shown,
    })
    hook.rerender({ value: null })
    expect(hook.result.current).toBe('120 €')
    act(() => vi.runAllTimers())
    expect(hook.result.current).toBeNull()
    vi.useRealTimers()
  })
})
