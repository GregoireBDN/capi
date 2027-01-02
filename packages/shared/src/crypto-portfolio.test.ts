import { describe, expect, it } from 'vitest'
import {
  accountFreshness,
  ageText,
  assetCards,
  assetLabel,
  busyText,
  canRefresh,
  cryptoCurve,
  cryptoMonthEnds,
  placeShare,
  putAndGained,
  refreshedToast,
  shareText,
  splitParts,
  unknownCostNote,
} from './crypto-portfolio'
import type { PortfolioAccount } from './crypto-portfolio'

const NOW = new Date('2026-11-19T10:00:00Z')

function account(patch: Partial<PortfolioAccount>): PortfolioAccount {
  return { source: 'manual', updatedAt: null, sync: null, ...patch }
}

const sync = (patch: Partial<NonNullable<PortfolioAccount['sync']>>) => ({
  enabled: true,
  failedAt: null,
  syncing: false,
  ...patch,
})

describe('ageText', () => {
  it('counts recent times and dates older ones', () => {
    expect(ageText('2026-11-19T09:54:00Z', NOW)).toBe('il y a 6 min')
    expect(ageText('2026-11-16T10:00:00Z', NOW)).toBe('il y a 3 j')
    expect(ageText('2026-10-12T10:00:00Z', NOW)).toBe('le 12 oct.')
    expect(ageText('2026-10-01T10:00:00Z', NOW)).toBe('le 1er oct.')
  })
})

describe('accountFreshness', () => {
  it('asks an exchange for its first or a newer export', () => {
    expect(accountFreshness(account({ source: 'exchange' }), NOW)).toEqual({
      text: 'Plateforme · aucun export',
      short: 'aucun export',
      event: 'export',
      warning: 'à importer',
    })
    expect(
      accountFreshness(
        account({ source: 'exchange', updatedAt: '2026-11-17T10:00:00Z' }),
        NOW,
      ),
    ).toEqual({
      text: 'Plateforme · export importé il y a 2 j',
      short: 'il y a 2 j',
      event: 'export',
      warning: null,
    })
    expect(
      accountFreshness(
        account({ source: 'exchange', updatedAt: '2026-09-02T10:00:00Z' }),
        NOW,
      ).warning,
    ).toBe('à mettre à jour')
  })

  it('says a wallet is being read while its sync runs (#381)', () => {
    expect(
      accountFreshness(
        account({
          source: 'wallet',
          updatedAt: '2026-11-19T09:54:00Z',
          sync: sync({ syncing: true }),
        }),
        NOW,
      ),
    ).toEqual({
      text: 'Wallet · lecture en cours…',
      short: 'lecture…',
      event: 'read',
      warning: null,
    })
  })

  it('says when a wallet was read, or why not', () => {
    const read = '2026-11-19T09:54:00Z'
    expect(
      accountFreshness(
        account({
          source: 'wallet',
          updatedAt: read,
          sync: sync({}),
        }),
        NOW,
      ),
    ).toEqual({
      text: 'Wallet · lu il y a 6 min',
      short: 'il y a 6 min',
      event: 'read',
      warning: null,
    })
    expect(
      accountFreshness(
        account({
          source: 'wallet',
          updatedAt: read,
          sync: sync({ failedAt: read }),
        }),
        NOW,
      ).warning,
    ).toBe('lecture en échec')
    expect(
      accountFreshness(account({ source: 'wallet', sync: sync({}) }), NOW),
    ).toEqual({
      text: 'Wallet · jamais lu',
      short: 'jamais lu',
      event: 'read',
      warning: 'à lire',
    })
    expect(
      accountFreshness(
        account({ source: 'wallet', sync: sync({ enabled: false }) }),
        NOW,
      ),
    ).toEqual({
      text: 'Wallet · synchro désactivée',
      short: 'sans synchro',
      event: 'read',
      warning: null,
    })
  })

  it('dates the last line edited by hand', () => {
    expect(
      accountFreshness(account({ updatedAt: '2026-10-02T10:00:00Z' }), NOW),
    ).toEqual({
      text: 'Saisie manuelle · modifiée le 2 oct.',
      short: 'le 2 oct.',
      event: 'edit',
      warning: null,
    })
    expect(accountFreshness(account({}), NOW).text).toBe(
      'Saisie manuelle · vide',
    )
  })
})

const PALETTE = { parts: ['one', 'two'], last: 'last', other: 'other' }
const plain = (value: string) => value.replace(/\s/g, ' ')

describe('the split', () => {
  it('gives a coin its own colour, the others the palette in turn', () => {
    const assets = [
      { assetId: 'bitcoin', symbol: 'BTC', valueCents: 500 },
      { assetId: 'x', symbol: 'XYZ', valueCents: 400 },
      { assetId: 'y', symbol: 'YYY', valueCents: 300 },
      { assetId: 'z', symbol: 'ZZZ', valueCents: 200 },
      { assetId: 'none', symbol: 'NON', valueCents: null },
    ]
    expect(splitParts(assets, PALETTE).map((p) => [p.label, p.color])).toEqual([
      ['BTC', '#F7931A'],
      ['XYZ', 'one'],
      ['YYY', 'two'],
      ['ZZZ', 'last'],
    ])
  })

  it('writes a share, never rounded to nothing', () => {
    expect(shareText(100, 1000)).toBe('10 %')
    expect(shareText(1, 1000)).toBe('< 1 %')
  })
})

describe('putAndGained', () => {
  const bar = (
    valueCents: number,
    investedCents: number,
    gainCents: number,
    fiatCents = 0,
  ) => {
    const made = putAndGained({
      valueCents,
      investedCents,
      gainCents,
      fiatCents,
    })
    return { ...made, label: made?.label.replace(/\s/g, ' ') }
  }

  it('counts the euros waiting as put in, then what was gained', () => {
    expect(bar(145_000, 120_000, 25_000, 20_000)).toMatchObject({
      lost: false,
      keptCents: 120_000,
      changeCents: 25_000,
      label: '1 200 € mis, 250 € gagnés',
    })
  })

  it('shows what is left, then what was lost', () => {
    expect(bar(90_000, 120_000, -30_000)).toMatchObject({
      lost: true,
      keptCents: 90_000,
      changeCents: 30_000,
      label: '1 200 € mis, 300 € perdus',
    })
  })

  it('never says « mis » when a coin has no known cost', () => {
    expect(bar(200_000, 120_000, 25_000)).toMatchObject({
      keptCents: 175_000,
      changeCents: 25_000,
      whole: false,
      label: '1 750 € hors gain, 250 € gagnés',
    })
  })

  it('says nothing without a known cost', () => {
    expect(
      putAndGained({
        valueCents: 900,
        investedCents: null,
        fiatCents: 0,
        gainCents: null,
      }),
    ).toBeNull()
    expect(
      putAndGained({
        valueCents: 500,
        investedCents: 500,
        fiatCents: 500,
        gainCents: 0,
      }),
    ).toBeNull()
  })
})

describe('the curve', () => {
  const month = (name: string, cents: number | null) => ({
    month: name,
    accounts:
      cents === null
        ? [{ type: 'checking', balanceCents: 5 }]
        : [
            { type: 'crypto', balanceCents: cents },
            { type: 'checking', balanceCents: 5 },
          ],
  })

  it('keeps the past month ends that hold crypto', () => {
    expect(
      cryptoMonthEnds([
        month('2026-09', null),
        month('2026-10', 1000),
        month('2026-11', 2000),
      ]),
    ).toEqual([{ cents: 1000, label: 'Fin oct. 2026' }])
  })

  it('offers a longer period once the data goes past the shorter one', () => {
    const ends = Array.from({ length: 8 }, (_, i) => ({
      cents: i,
      label: `${i}`,
    }))
    const curve = cryptoCurve(ends, 99, 24)
    expect(curve.periods.map((p) => p.value)).toEqual([6, 12])
    expect(curve.period).toBe(12)
    expect(curve.points).toHaveLength(9)
    expect(curve.points.at(-1)).toEqual({ cents: 99, label: 'Aujourd’hui' })
    expect(cryptoCurve(ends, 99, 6).points).toHaveLength(7)
  })
})

describe('the asset cards', () => {
  it('shares the whole between the priced coins and the euros waiting', () => {
    const cards = assetCards({
      assets: [{ valueCents: 600 }, { valueCents: null }, { valueCents: 200 }],
      totals: { fiatCents: 200 },
    })
    expect(cards.priced).toHaveLength(2)
    expect(cards.unpriced).toHaveLength(1)
    expect(cards.shareOf(600)).toBe(0.6)
    expect(cards.shareOf(null)).toBeNull()
  })

  it('reads a card aloud and says what its result leaves out', () => {
    const asset = {
      name: 'Bitcoin',
      symbol: 'BTC',
      quantity: '0.5',
      valueCents: 3_000_000,
      investedCents: 2_000_000,
      gainCents: 1_000_000,
      unknownQuantity: '0.100000000000000000',
    }
    expect(plain(assetLabel(asset))).toBe(
      'Bitcoin, 30 000,00 €, 0,5 BTC, +10 000 € depuis l’achat',
    )
    expect(unknownCostNote(asset)).toBe(
      'Dont 0,1 BTC sans coût connu, hors résultat',
    )
    expect(unknownCostNote({ ...asset, unknownQuantity: '0.000' })).toBeNull()
  })

  it('measures an account against the asset only when several hold it', () => {
    const asset = { valueCents: 1000, places: [{}, {}] }
    expect(placeShare(asset, { valueCents: 250 })).toBe(0.25)
    expect(
      placeShare({ ...asset, places: [{}] }, { valueCents: 1000 }),
    ).toBeNull()
    expect(placeShare(asset, { valueCents: null })).toBeNull()
  })
})

describe('« Actualiser »', () => {
  const wallet = account({ source: 'wallet', sync: sync({}) })
  const portfolio = {
    priceApiEnabled: false,
    walletSyncEnabled: true,
    accounts: [wallet],
  }

  it('is offered when prices or a wallet can be read', () => {
    expect(canRefresh(portfolio)).toBe(true)
    expect(canRefresh({ ...portfolio, accounts: [account({})] })).toBe(false)
    expect(
      canRefresh({ ...portfolio, accounts: [], priceApiEnabled: true }),
    ).toBe(true)
  })

  it('says what is being read, only while it is', () => {
    expect(busyText(portfolio, false, false)).toBeNull()
    expect(busyText(portfolio, true, false)).toBe(
      'Lecture des wallets et des cours…',
    )
    expect(busyText(portfolio, false, true)).toBe('Actualisation des cours…')
    expect(
      busyText(
        {
          ...portfolio,
          accounts: [
            account({ source: 'wallet', sync: sync({ syncing: true }) }),
          ],
        },
        false,
        false,
      ),
    ).toBe('Lecture des wallets…')
  })

  it('answers what went wrong first', () => {
    expect(refreshedToast(portfolio)).toEqual({
      ok: true,
      text: 'Cryptos actualisées',
    })
    expect(refreshedToast({ ...portfolio, refreshFailed: true }).ok).toBe(false)
    expect(
      refreshedToast({
        ...portfolio,
        accounts: [
          account({
            source: 'wallet',
            sync: sync({ failedAt: '2026-11-19T09:00:00Z' }),
          }),
        ],
      }).text,
    ).toBe('Un wallet pas lu, réessayez plus tard')
  })
})
