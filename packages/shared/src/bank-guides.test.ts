import { describe, expect, it } from 'vitest'
import {
  BANK_GUIDES,
  bankGuideFor,
  guideInk,
  guideToConfirm,
  guideLength,
  guidePlaceWords,
  isRinged,
  searchBankGuides,
} from './bank-guides'
import type { GuidePiece, GuideStep } from './bank-guides'

/** What the ring points at, or undefined when it points at nothing. */
function ringed(step: GuideStep): string | GuidePiece | undefined {
  if (step.ring.at === 'nav') return step.nav[step.ring.index]
  const piece = step.body.at(step.ring.index)
  if (step.ring.item === undefined) return piece
  if (piece?.kind !== 'menu' && piece?.kind !== 'chips') return undefined
  return piece.items[step.ring.item]
}

describe('the registry of export guides', () => {
  it('has BoursoBank and CIC, each once', () => {
    const ids = BANK_GUIDES.map((guide) => guide.id)
    expect(ids).toEqual(expect.arrayContaining(['boursobank', 'cic']))
    expect(new Set(ids).size).toBe(ids.length)
  })

  describe.each(BANK_GUIDES)('$name', (guide) => {
    it('says where its path was read, and the day', () => {
      // An https page of the site it names.
      const [, host] = /^https:\/\/([^/]+)\/.+/.exec(guide.source.url) ?? []
      expect(host).toContain(guide.source.site)
      expect(guide.source.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(Number.isNaN(Date.parse(guide.source.readOn))).toBe(false)
    })

    it('is to confirm until someone with an account followed it', () => {
      expect(guideToConfirm(guide)).toBe(guide.checkedOn === null)
      if (guide.checkedOn !== null) {
        expect(guide.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        // Followed after it was read, never before.
        expect(guide.checkedOn >= guide.source.readOn).toBe(true)
      }
    })

    it('has 2 to 5 steps', () => {
      expect(guide.steps.length).toBeGreaterThanOrEqual(2)
      expect(guide.steps.length).toBeLessThanOrEqual(5)
      expect(guideLength(guide)).toBe(guide.steps.length + 1)
    })

    it('rings exactly one piece on each step, one that is drawn', () => {
      for (const step of guide.steps) {
        expect(ringed(step)).toBeDefined()
        // A grey line stands for what the guide leaves out: never pressed.
        expect(ringed(step)).not.toMatchObject({ kind: 'line' })
        expect(step.say.trim()).not.toBe('')
        expect(step.nav.length).toBeGreaterThan(0)
        expect(step.body.length).toBeGreaterThan(0)
      }
    })

    it('is drawn in two colours, with initials and no logo', () => {
      expect(guide.color).toMatch(/^#[0-9a-f]{6}$/)
      expect(guide.accent).toMatch(/^#[0-9a-f]{6}$/)
      expect(guide.initials).toMatch(/^\p{Lu}{1,2}$/u)
      expect(guide).not.toHaveProperty('logo')
    })

    it('is found by its own name', () => {
      expect(bankGuideFor(guide.name)).toBe(guide)
      expect(searchBankGuides(guide.name)).toContain(guide)
    })
  })
})

describe('bankGuideFor', () => {
  it('finds a bank on whole words, whatever the case and accents', () => {
    expect(bankGuideFor('CIC Est')?.id).toBe('cic')
    expect(bankGuideFor('Boursorama Banque')?.id).toBe('boursobank')
    expect(bankGuideFor('  cic ')?.id).toBe('cic')
  })

  it('finds nothing for another bank, a part of a word or no name', () => {
    expect(bankGuideFor('Banque Cicero')).toBeNull()
    expect(bankGuideFor('Une autre banque')).toBeNull()
    expect(bankGuideFor('')).toBeNull()
    expect(bankGuideFor(null)).toBeNull()
  })
})

describe('searchBankGuides', () => {
  it('gives every bank while nothing is typed', () => {
    expect(searchBankGuides('  ')).toBe(BANK_GUIDES)
  })

  it('filters on the name and the other names', () => {
    expect(searchBankGuides('bourso').map((guide) => guide.id)).toEqual([
      'boursobank',
    ])
    expect(searchBankGuides('zzz')).toEqual([])
  })
})

describe('the words and the ring', () => {
  it('says where the export is', () => {
    expect(guidePlaceWords('site')).toBe('Sur le site')
    expect(guidePlaceWords('app')).toBe('Dans l’appli')
    expect(guidePlaceWords('both')).toBe('Site ou appli')
  })

  it('rings a piece, or one entry of it', () => {
    expect(isRinged({ at: 'body', index: 1 }, 1)).toBe(true)
    expect(isRinged({ at: 'body', index: 1 }, 0)).toBe(false)
    expect(isRinged({ at: 'body', index: 0, item: 1 }, 0, 1)).toBe(true)
    expect(isRinged({ at: 'body', index: 0, item: 1 }, 0, 0)).toBe(false)
    expect(isRinged({ at: 'nav', index: 0 }, 0)).toBe(false)
  })

  it('writes in white on a dark colour, in dark on a light one', () => {
    expect(guideInk('#0d1b3e')).toBe('#ffffff')
    expect(guideInk('#d5001c')).toBe('#ffffff')
    expect(guideInk('#ffd400')).toBe('#1d1d1b')
  })
})
