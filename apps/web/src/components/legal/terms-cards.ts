import type { ArtShape, PrivacyArt } from '@capi/shared/privacy-art'
import type { Poster } from '#/components/posters'

/**
 * The terms in six posters, on top of `/conditions` (the owner, 2027-01-01),
 * drawn like « Confidentialité »'s. Web only, like the page. Every line must
 * agree with the whole text in `terms.ts`.
 */

const disc = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`

type Pair = readonly [number, number]

/** A box with round corners: its top left one, its size, their radius. */
const box = ([x, y]: Pair, [w, h]: Pair, r: number): string =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`

const main = (d: string, line?: number): ArtShape => ({
  d,
  paint: 'main',
  line,
})
const accent = (d: string, line?: number): ArtShape => ({
  d,
  paint: 'accent',
  line,
})
const ground = (d: string, line?: number): ArtShape => ({
  d,
  paint: 'ground',
  line,
})

const TAG = 'translate(176 150) rotate(-14)'
const onTag = (shape: ArtShape): ArtShape => ({ ...shape, at: TAG })

/** A price tag: 0 €. */
const FREE: PrivacyArt = {
  ground: '#2f63e1',
  accent: '#14204a',
  parts: [
    {
      from: { x: -40, turn: -16 },
      shapes: [
        main(
          'M-150 0L-92-78a26 26 0 0 1 21-10H122a28 28 0 0 1 28 28V60a28 28 0 0 1-28 28H-71a26 26 0 0 1-21-10Z',
        ),
        ground(disc(-98, 0, 13)),
        accent(
          'M-20-44c-24 0-36 18-36 44s12 44 36 44 36-18 36-44-12-44-36-44Z',
          17,
        ),
        accent('M110-30A32 32 0 1 0 110 30M42-9H92M42 9H88', 12),
      ].map(onTag),
    },
  ],
}

/** A bank, struck out. */
const NOT_A_BANK: PrivacyArt = {
  ground: '#111a3a',
  accent: '#4f7ff5',
  parts: [
    {
      shapes: [
        accent('M173 26L302 92a10 10 0 0 1-5 19H49a10 10 0 0 1-5-19Z'),
        main(
          [56, 120, 184, 248].map((x) => box([x, 124], [32, 84], 8)).join(''),
        ),
        accent(box([44, 222], [258, 30], 12)),
        ground(disc(173, 80, 13)),
      ],
    },
    {
      from: { x: -90, y: 81 },
      shapes: [ground('M40 262L306 22', 38), main('M40 262L306 22', 16)],
    },
  ],
}

/** What Capi says, and a question on it. */
const DOUBT: PrivacyArt = {
  ground: '#6a53e8',
  accent: '#ffd23c',
  parts: [
    {
      shapes: [
        main(`${box([40, 40], [210, 150], 34)}M84 176l58 6l-58 50Z`),
        ground('M82 92H206M82 134H160', 16),
      ],
    },
    {
      from: { x: 60, y: 30 },
      shapes: [
        ground(disc(256, 186, 66)),
        accent(disc(256, 186, 56)),
        ground('M236 172a20 20 0 1 1 30 17c-7 4-10 8-10 15M256 220v1', 12),
      ],
    },
  ],
}

/** One key. */
const ONE_KEY: PrivacyArt = {
  ground: '#cf3b7a',
  accent: '#cf3b7a',
  parts: [
    {
      from: { x: -40, y: -34, turn: -20 },
      shapes: [
        main(disc(122, 116, 82)),
        accent(disc(122, 116, 34)),
        main('M182 172L282 262M238 224l26-28M262 246l22-24', 27),
      ],
    },
  ],
}

/** A statement of one's own. */
const OWN: PrivacyArt = {
  ground: '#0f7f78',
  accent: '#bdf0e6',
  parts: [
    { shapes: [{ ...main(box([150, 26], [146, 196], 20)), opacity: 0.35 }] },
    {
      from: { x: 60, y: -20 },
      shapes: [
        main(box([54, 54], [156, 206], 22)),
        ground('M84 100H178M84 138H150M84 176H164', 14),
      ],
    },
    {
      shapes: [
        ground(disc(232, 206, 58)),
        accent(disc(232, 206, 47)),
        ground('M210 206l16 16 29-32', 13),
      ],
    },
  ],
}

/** A door, open. */
const LEAVE: PrivacyArt = {
  ground: '#cc4a12',
  accent: '#ffc9ae',
  parts: [
    {
      shapes: [
        accent(box([62, 24], [150, 236], 22)),
        main(
          'M62 46a22 22 0 0 1 22-22L160 52a18 18 0 0 1 12 17V264a14 14 0 0 1-20 13L74 254a18 18 0 0 1-12-17Z',
        ),
        ground(disc(146, 164, 10)),
      ],
    },
    {
      from: { x: -70 },
      shapes: [main('M232 146H316M284 112l34 34-34 34', 19)],
    },
  ],
}

export const TERMS_CARDS: readonly Poster[] = [
  {
    id: 'free',
    title: 'Gratuit,\nsans pub',
    line: 'Sur invitation. Fait par une personne, pas une entreprise.',
    art: FREE,
  },
  {
    id: 'not-a-bank',
    title: 'Capi n’est pas\nune banque',
    line: 'Il ne déplace pas ton argent et ne donne pas de conseils.',
    art: NOT_A_BANK,
  },
  {
    id: 'doubt',
    title: 'Un doute\u00a0?\nTa banque\na raison',
    line: 'Les chiffres de Capi peuvent être faux.',
    art: DOUBT,
  },
  {
    id: 'one-key',
    title: 'Un compte,\nune personne',
    line: 'Dès 18 ans. Ton mot de passe reste à toi.',
    art: ONE_KEY,
  },
  {
    id: 'own',
    title: 'Tes relevés,\npas ceux\ndes autres',
    line: 'Sauf s’ils sont d’accord.',
    art: OWN,
  },
  {
    id: 'leave',
    title: 'Tu pars\nquand tu veux',
    line: 'Et si Capi ferme, tu le sais 30\u00a0jours avant.',
    art: LEAVE,
  },
]
