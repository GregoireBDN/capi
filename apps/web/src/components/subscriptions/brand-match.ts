import { BRAND_LOGOS } from './brand-logos.gen'
import type { BrandLogo } from './brand-logos.gen'

/**
 * Brand logos of subscriptions (#1217): which bundled brand a name stands
 * for. Pure, no request: the logos are served by the app (`/brands/`).
 */

/** A name's words: lower case, without accents, « + » read « plus ». */
export function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('+', ' plus ')
    .replaceAll('&', ' and ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** A name glued into one word (« Apple TV+ » → « appletvplus »). */
function compact(text: string): string {
  return wordsOf(text).join('')
}

/** Below this a name is too short to stand for a brand on its own (« EA »). */
const MIN_LENGTH = 3

/** Brands that carry another one's payment (« PAYPAL *SPOTIFY »). */
const CARRIERS = new Set(['paypal', 'apple', 'google', 'googleplay', 'lydia'])

type Key = { brand: BrandLogo; key: string }

const KEYS: Map<string, Key[]> = (() => {
  const keys = new Map<string, Key[]>()
  for (const brand of BRAND_LOGOS) {
    for (const name of [brand.title, ...brand.aka]) {
      const key = compact(name)
      if (key.length < MIN_LENGTH) continue
      const list = keys.get(key) ?? []
      if (!list.some((k) => k.brand === brand)) {
        list.push({ brand, key })
      }
      keys.set(key, list)
    }
  }
  return keys
})()

/** The longest run of words a brand name is matched against. */
const MAX_WORDS = 4

type Hit = { brand: BrandLogo; start: number; length: number }

function better(a: Hit, b: Hit | undefined): boolean {
  if (!b) return true
  const carrierA = CARRIERS.has(a.brand.slug)
  const carrierB = CARRIERS.has(b.brand.slug)
  if (carrierA !== carrierB) return carrierB
  if (a.length !== b.length) return a.length > b.length
  return a.start < b.start
}

/**
 * The brand a subscription's name stands for, if the app has its logo: a run
 * of whole words of the name equals a brand's title or other name (case,
 * accents, spaces and « + » ignored), so « Netflix Premium », « PAYPAL
 * *SPOTIFY » and « Apple TV+ » match, but a word inside another word never
 * does (« Freebox » is not « Free »), nor a name under three letters. The
 * longest brand wins (« Apple Music » over « Apple »), and a payment carrier
 * (PayPal, Apple, Google) only when nothing else matches.
 */
export function brandForName(name: string): BrandLogo | undefined {
  const words = wordsOf(name)
  let best: Hit | undefined
  for (let start = 0; start < words.length; start += 1) {
    let glued = ''
    for (
      let end = start;
      end < Math.min(words.length, start + MAX_WORDS);
      end += 1
    ) {
      glued += words[end]
      if (glued.length < MIN_LENGTH) continue
      for (const { brand } of KEYS.get(glued) ?? []) {
        const hit = { brand, start, length: glued.length }
        if (better(hit, best)) best = hit
      }
    }
  }
  return best?.brand
}

/** A bundled brand by its slug. */
export function brandBySlug(slug: string): BrandLogo | undefined {
  return BRAND_LOGOS.find((brand) => brand.slug === slug)
}

/** The served file of a brand's mark. */
export function brandLogoUrl(brand: BrandLogo): string {
  return `/brands/${brand.slug}.svg`
}

/**
 * The bundled brands whose name contains the search, by words (« app » finds
 * Apple Music, « tv » Apple TV), the best first: a name starting with it,
 * then the rest, each alphabetically.
 */
export function searchBrands(query: string): BrandLogo[] {
  const needle = compact(query)
  if (!needle) return [...BRAND_LOGOS]
  const scored: { brand: BrandLogo; rank: number }[] = []
  for (const brand of BRAND_LOGOS) {
    const names = [brand.title, ...brand.aka].map(compact)
    if (names.some((n) => n.startsWith(needle))) scored.push({ brand, rank: 0 })
    else if (names.some((n) => n.includes(needle)))
      scored.push({ brand, rank: 1 })
  }
  return scored
    .sort(
      (a, b) => a.rank - b.rank || a.brand.title.localeCompare(b.brand.title),
    )
    .map((s) => s.brand)
}
