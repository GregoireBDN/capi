import { describe, expect, it } from 'vitest'
import {
  foundAccountsNamed,
  welcomeBankFeeds,
  welcomeFoundAccounts,
  WELCOME_WAIT_MS,
  welcomeStillWaits,
  anotherAccountName,
  firstAccountOf,
  kindTakesStatement,
  foundLines,
  monthParts,
  offeredNeeds,
  previewFound,
  previewNeedsReview,
  readingTitle,
  spentLabel,
  welcomeCards,
  welcomeDot,
  welcomeStepBefore,
} from './welcome'
import type { WelcomePreview, WelcomeSummary } from './welcome'

const row = (
  status: 'new' | 'duplicate' | 'conflict',
  categoryId: string | null = null,
) => ({ status, categoryId })

const preview = (
  over: Partial<NonNullable<WelcomePreview['preview']>> = {},
): WelcomePreview => ({
  periodStart: '2026-09-03',
  periodEnd: '2026-11-28',
  preview: {
    issues: [],
    ignoredColumns: [],
    rows: [row('new', 'a'), row('new', 'a'), row('new', 'b'), row('new')],
    unmatchedManual: [],
    missingExpected: [],
    ...over,
  },
})

const summary: WelcomeSummary = {
  month: {
    month: '2026-11',
    status: 'complete',
    throughDay: null,
    expenseCents: 184_200,
    categories: [
      {
        categoryId: 'c1',
        name: 'Logement',
        color: '#d97706',
        icon: 'home',
        spentCents: 69_000,
      },
      {
        categoryId: null,
        name: null,
        color: null,
        icon: null,
        spentCents: 41_200,
      },
    ],
    restCents: 74_000,
  },
  recurring: { count: 6, monthlyCents: 8_700 },
  savedCents: 23_000,
  suggested: ['subscriptions', 'envelopes'],
}

describe('firstAccountOf', () => {
  it('makes the checking account at the bank chosen', () => {
    expect(firstAccountOf('CIC')).toEqual({
      name: 'Compte courant',
      type: 'checking',
      institution: 'CIC',
    })
  })

  it('names no bank for « Autre banque »', () => {
    expect(firstAccountOf(undefined)).toEqual({
      name: 'Compte courant',
      type: 'checking',
    })
  })
})

describe('the preview of a first statement', () => {
  it('is confirmed from the welcome when nothing is to decide', () => {
    expect(previewNeedsReview(preview())).toBe(false)
  })

  it.each([
    ['an invalid line', { issues: [{}] }],
    ['an unknown column', { ignoredColumns: ['Devise'] }],
    ['a conflict', { rows: [row('new'), row('conflict')] }],
    ['an expense typed by hand', { unmatchedManual: [{}] }],
    ['a missing expected charge', { missingExpected: [{}] }],
    ['nothing new', { rows: [row('duplicate')] }],
  ])('goes to the review page with %s', (_, over) => {
    expect(previewNeedsReview(preview(over))).toBe(true)
  })

  it('counts what will be written, its categories and its months', () => {
    const found = previewFound(
      preview({
        rows: [row('new', 'a'), row('new', 'b'), row('duplicate', 'c')],
      }),
    )
    expect(found).toEqual({ operations: 2, categories: 2, months: 3 })
    expect(readingTitle(found)).toBe('Capi lit 3 mois')
    expect(foundLines(found)).toEqual(['2 opérations', '2 catégories'])
  })

  it('spans a year end, and says less without dates', () => {
    expect(
      previewFound({
        ...preview(),
        periodStart: '2026-12-20',
        periodEnd: '2027-01-05',
      }).months,
    ).toBe(2)
    const undated = previewFound({ ...preview(), periodStart: null })
    expect(readingTitle(undated)).toBe('Capi lit ton relevé')
  })
})

describe('« Ton mois »', () => {
  it('names the month, up to its last known day when partial', () => {
    expect(spentLabel(summary.month!)).toBe('Dépensé en novembre')
    expect(
      spentLabel({ ...summary.month!, status: 'partial', throughDay: 12 }),
    ).toBe('Dépensé au 12 novembre')
  })

  it('draws the biggest categories, then the rest', () => {
    expect(
      monthParts(summary.month!).map((part) => [part.label, part.value]),
    ).toEqual([
      ['Logement', 69_000],
      ['Sans catégorie', 41_200],
      ['Le reste', 74_000],
    ])
  })

  it('tells up to three things found', () => {
    expect(
      welcomeCards(summary).map((card) => [
        card.title,
        card.subtitle,
        card.amount,
      ]),
    ).toEqual([
      ['Logement', 'Le plus gros poste', '690\u00a0€'],
      ['6 abonnements', 'Chaque mois', '87\u00a0€'],
      ['Mis de côté', 'En novembre', '230\u00a0€'],
    ])
  })

  it('leaves out what has nothing to say', () => {
    expect(
      welcomeCards({ ...summary, recurring: null, savedCents: -500 }).map(
        (card) => card.kind,
      ),
    ).toEqual(['category'])
    expect(welcomeCards({ ...summary, month: null })).toEqual([])
  })
})

describe('« On garde quoi ? »', () => {
  it('puts what was found first', () => {
    expect(offeredNeeds(['envelopes', 'subscriptions']).slice(0, 3)).toEqual([
      'subscriptions',
      'envelopes',
      'assistant',
    ])
  })
})

describe('« Ajouter un compte »', () => {
  it('takes a statement for a bank account only', () => {
    expect(kindTakesStatement('savings')).toBe(true)
    expect(kindTakesStatement('brokerage')).toBe(false)
    expect(anotherAccountName('brokerage', ['PEA'])).toBe('PEA 2')
  })

  it('names another account by its kind, numbered when taken', () => {
    expect(anotherAccountName('savings', ['Compte courant'])).toBe('Livret')
    expect(anotherAccountName('checking', ['Compte courant'])).toBe(
      'Compte courant 2',
    )
    expect(anotherAccountName('savings', ['Livret', 'Livret 2'])).toBe(
      'Livret 3',
    )
  })
})

describe('welcomeStillWaits', () => {
  it('waits half an hour for a statement confirmed elsewhere', () => {
    expect(welcomeStillWaits(null, 1_000)).toBe(false)
    expect(welcomeStillWaits(1_000, 1_000 + WELCOME_WAIT_MS - 1)).toBe(true)
    expect(welcomeStillWaits(1_000, 1_000 + WELCOME_WAIT_MS)).toBe(false)
  })
})

describe('welcomeBankFeeds', () => {
  const opened = [
    { id: 'b1', kind: 'checking', currency: 'EUR' },
    { id: 'b2', kind: 'savings', currency: 'EUR' },
    { id: 'b3', kind: 'savings', currency: 'EUR' },
    { id: 'b4', kind: 'card', currency: 'EUR' },
    { id: 'b5', kind: 'checking', currency: 'USD' },
  ]

  const held = [
    { id: 'a1', type: 'checking', name: 'Courant CIC', takesImports: true },
    { id: 'a2', type: 'savings', name: 'Livret', takesImports: false },
  ]

  it('finds the euro checking and savings accounts, on a free account or one to make', () => {
    expect(welcomeFoundAccounts(opened, held)).toEqual([
      { id: 'b1', kind: 'checking', name: 'Courant CIC', accountId: 'a1' },
      { id: 'b2', kind: 'savings', name: 'Livret 2', accountId: null },
      { id: 'b3', kind: 'savings', name: 'Livret 3', accountId: null },
    ])
  })

  it('shows the current account first', () => {
    const found = welcomeFoundAccounts([...opened].reverse(), [])
    expect(found.map(({ id }) => id)).toEqual(['b1', 'b3', 'b2'])
  })

  it('wants a name for every account', () => {
    const found = welcomeFoundAccounts(opened, [])
    expect(foundAccountsNamed(found)).toBe(true)
    expect(foundAccountsNamed([{ ...found[0], name: '  ' }])).toBe(false)
  })

  it('makes the missing accounts under the names kept, and feeds nothing else', async () => {
    const made: string[] = []
    const found = welcomeFoundAccounts(opened, held).map((account) =>
      account.id === 'b2' ? { ...account, name: ' Livret A ' } : account,
    )
    const feeds = await welcomeBankFeeds(opened, found, (kind, name) => {
      made.push(`${kind}:${name}`)
      return Promise.resolve({ id: `new-${made.length}` })
    })
    expect(feeds).toEqual({
      b1: 'a1',
      b2: 'new-1',
      b3: 'new-2',
      b4: null,
      b5: null,
    })
    expect(made).toEqual(['savings:Livret A', 'savings:Livret 3'])
  })
})

describe('welcomeStepBefore', () => {
  it('goes back to the first screen from its ways', () => {
    expect(welcomeStepBefore('bank', undefined)).toBe('ways')
    expect(welcomeStepBefore('guide', undefined)).toBe('ways')
    expect(welcomeStepBefore('accounts', undefined)).toBe('ways')
    expect(welcomeStepBefore('balance', undefined)).toBe('ways')
  })

  it('goes back to « Tu as » from another account, to the needs from there', () => {
    expect(welcomeStepBefore('another', 'savings')).toBe('worth')
    expect(welcomeStepBefore('balance', 'savings')).toBe('another')
    // Only a bank account has two ways to go back to.
    expect(welcomeStepBefore('balance', 'brokerage')).toBe('worth')
    expect(welcomeStepBefore('balance', 'meal_voucher')).toBe('worth')
    expect(welcomeStepBefore('worth', 'savings')).toBe('needs')
    expect(welcomeStepBefore('needs', undefined)).toBe('month')
    // Begun with a typed balance: no month to go back to.
    expect(welcomeStepBefore('needs', undefined, false)).toBeNull()
  })

  it('goes back through the assistants from the recovery key (#1568)', () => {
    expect(welcomeStepBefore('key', undefined)).toBe('assistant')
    expect(welcomeStepBefore('connect', undefined)).toBe('assistant')
    expect(welcomeStepBefore('assistant', undefined)).toBe('worth')
  })

  it('leaves the others to their keys', () => {
    expect(welcomeStepBefore('ways', undefined)).toBeNull()
    expect(welcomeStepBefore('reading', undefined)).toBeNull()
    expect(welcomeStepBefore('month', undefined)).toBeNull()
  })
})

describe('welcomeDot', () => {
  it('lights the dot of each screen', () => {
    expect(welcomeDot('ways', false)).toBe(1)
    expect(welcomeDot('reading', false)).toBe(2)
    expect(welcomeDot('month', false)).toBe(2)
    expect(welcomeDot('needs', false)).toBe(3)
    expect(welcomeDot('worth', false)).toBe(4)
    expect(welcomeDot('key', false)).toBe(4)
  })

  it('keeps another account on « Tu as », whatever its screen', () => {
    expect(welcomeDot('balance', true)).toBe(4)
    expect(welcomeDot('reading', true)).toBe(4)
    // Back to the needs after one was added.
    expect(welcomeDot('needs', true)).toBe(3)
    expect(welcomeDot('assistant', true)).toBe(4)
    expect(welcomeDot('key', true)).toBe(4)
  })
})
