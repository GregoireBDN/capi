import { describe, expect, it } from 'vitest'
import {
  BANK_GUIDES,
  bankGuideFor,
  guideDetour,
  guideInk,
  guideLength,
  guidePath,
  guidePlaceWord,
  guidePlaceWords,
  guidePlaces,
  guideToConfirm,
  isRinged,
  searchBankGuides,
} from './bank-guides'
import type {
  BankGuide,
  GuidePath,
  GuidePiece,
  GuidePlace,
  GuideStep,
} from './bank-guides'

/** What the ring points at, or undefined when it points at nothing. */
function ringed(step: GuideStep): string | GuidePiece | undefined {
  if (step.ring.at === 'nav') return step.nav[step.ring.index]
  if (step.ring.at === 'share') return step.share && 'share'
  const piece = step.body.at(step.ring.index)
  if (step.ring.item === undefined) return piece
  return piece && 'items' in piece ? piece.items[step.ring.item] : undefined
}

describe('the registry of export guides', () => {
  it('has each bank once, in the order of the alphabet', () => {
    const ids = BANK_GUIDES.map((guide) => guide.id)
    expect(ids).toHaveLength(13)
    expect(new Set(ids).size).toBe(ids.length)
    const names = BANK_GUIDES.map((guide) => guide.name)
    expect([...names].sort((a, b) => a.localeCompare(b, 'fr'))).toEqual(names)
  })

  describe.each(BANK_GUIDES)('$name', (guide) => {
    it('has one path per place, the site first', () => {
      const places = guidePlaces(guide)
      expect(places.length).toBeGreaterThan(0)
      expect(new Set(places).size).toBe(places.length)
      expect([...places].sort().reverse()).toEqual(places)
      for (const place of places) {
        expect(guidePath(guide, place).place).toBe(place)
      }
    })

    describe.each(guide.paths)('$place', (path) => {
      const day = 'url' in path.source ? path.source.readOn : path.source.toldOn

      it('says where it was read or when it was told', () => {
        expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(Number.isNaN(Date.parse(day))).toBe(false)
        if (!('url' in path.source)) return
        // An https page of the site it names.
        const [, host] = /^https:\/\/([^/]+)\/.+/.exec(path.source.url) ?? []
        expect(host).toContain(path.source.site)
      })

      it('is to confirm until someone with an account followed it', () => {
        expect(guideToConfirm(path)).toBe(path.checkedOn === null)
        if (path.checkedOn !== null) {
          expect(path.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
          // Followed after it was read, never before.
          expect(path.checkedOn >= day).toBe(true)
        }
      })

      it('has 2 to 5 steps', () => {
        expect(path.steps.length).toBeGreaterThanOrEqual(2)
        expect(path.steps.length).toBeLessThanOrEqual(5)
        expect(guideLength(path)).toBe(path.steps.length + 1)
      })

      it('rings exactly one piece on each step, one that is drawn', () => {
        for (const step of path.steps) {
          expect(ringed(step)).toBeDefined()
          // A grey line stands for what the guide leaves out: never pressed.
          expect(ringed(step)).not.toMatchObject({ kind: 'line' })
          expect(step.say.trim()).not.toBe('')
          // A quiet line stays short: the panel keeps its height.
          expect(step.hint?.length ?? 0).toBeLessThanOrEqual(64)
          expect(step.body.length).toBeGreaterThan(0)
          if (step.open !== undefined)
            expect(step.nav.at(step.open)).toBeDefined()
          for (const piece of step.body)
            if (piece.kind === 'choices')
              expect(piece.items.at(piece.chosen)).toBeDefined()
          // A site has a menu; an app's screen is drawn without one.
          if (path.place === 'site') expect(step.nav.length).toBeGreaterThan(0)
        }
      })
    })

    it('links its own site, by https, named by its host', () => {
      const [, host] = /^https:\/\/([^/]+)\/$/.exec(guide.site.url) ?? []
      expect(host).toContain(guide.site.name)
    })

    it('names its app by its App Store page, when it has one', () => {
      if (guide.appStore === undefined) return
      expect(guide.appStore).toMatch(
        /^https:\/\/apps\.apple\.com\/fr\/app\/id\d+$/,
      )
      expect(guidePlaces(guide)).toContain('app')
    })

    it('is drawn in two colours, with initials and no logo', () => {
      expect(guide.color).toMatch(/^#[0-9a-f]{6}$/)
      expect(guide.accent).toMatch(/^#[0-9a-f]{6}$/)
      for (const other of [guide.band, guide.appColor])
        if (other) expect(other).toMatch(/^#[0-9a-f]{6}$/)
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
    expect(bankGuideFor("Caisse d'Epargne")?.id).toBe('caisse-epargne')
    expect(bankGuideFor('Crédit Mutuel de Bretagne')?.id).toBe('credit-mutuel')
    expect(bankGuideFor('BNP')?.id).toBe('bnp-paribas')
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

const path = (place: GuidePlace): GuidePath => ({
  place,
  steps: [],
  source: { toldOn: '2026-12-28' },
  checkedOn: null,
})

const bank = (paths: GuidePath[]): BankGuide => ({
  id: 'bank',
  name: 'Banque',
  initials: 'B',
  color: '#000000',
  accent: '#ffffff',
  menu: 'bar',
  aliases: [],
  site: { url: 'https://banque.example/', name: 'banque.example' },
  paths,
})

describe('the words and the ring', () => {
  it('says where the export is', () => {
    const [site, app] = [path('site'), path('app')]
    expect(guidePlaceWords(bank([site]))).toBe('Sur le site')
    expect(guidePlaceWords(bank([app]))).toBe('Dans l’appli')
    expect(guidePlaceWords(bank([site, app]))).toBe('Site ou appli')
  })

  it('names a place, and falls back on the path a bank has', () => {
    expect(guidePlaceWord('site')).toBe('Sur le site')
    expect(guidePlaceWord('app')).toBe('Dans l’appli')
    const [site, app] = [path('site'), path('app')]
    expect(guidePath(bank([site, app]), 'app')).toBe(app)
    expect(guidePath(bank([site]), 'app')).toBe(site)
  })

  it('sends a place without steps through the other one', () => {
    const [site, app] = [path('site'), path('app')]
    expect(guideDetour(bank([site]), 'app')).toBe('Passe par le site')
    expect(guideDetour(bank([app]), 'site')).toBe('Passe par l’appli')
    expect(guideDetour(bank([site]), 'site')).toBeUndefined()
    expect(guideDetour(bank([site, app]), 'app')).toBeUndefined()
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
