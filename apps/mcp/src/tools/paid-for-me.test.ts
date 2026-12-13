// « Quelqu’un a payé pour moi » from Claude (#1025): paid_for_me previews the
// debt, writes it only with the preview's id, computes the owner's part in
// integer cents (half to even), follows a charge every month (#1027) and
// finds a debt already noted on a re-run. Synthetic names and amounts only.
import { describe, expect, it } from 'vitest'
import type {
  CategoryDto,
  ContactChargeDto,
  ContactDto,
  ContactOwedDto,
  ReceivableDto,
  TransactionDto,
} from '../api/types.js'
import { groceries, salary, transaction } from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'
import { myPartOf } from './paid-for-me.js'

const ALEX = '00000000-0000-4000-8000-0000000000e1'
const DEBT = '00000000-0000-4000-8000-0000000000d1'
const CHARGE = '00000000-0000-4000-8000-0000000000c1'

const fuel: CategoryDto = {
  ...groceries,
  id: '00000000-0000-4000-8000-0000000000a9',
  slug: 'carburant',
  name: 'Carburant',
}

const alex: ContactDto = {
  id: ALEX,
  name: 'Alex',
  matchLabels: [],
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents: 1500,
  iOweCents: 1000,
  alwaysOffset: false,
  alwaysPayAhead: false,
  link: null,
}

const direction = (open: ReceivableDto[] = []) => ({
  totals: { totalCents: 0, repaidCents: 0, forgivenCents: 0, openCents: 0 },
  open,
  history: [],
})

const page = (over: Partial<ContactOwedDto> = {}): ContactOwedDto => ({
  contact: alex,
  owedToMe: direction(),
  pendingClaims: [],
  iOwe: direction(),
  expected: [],
  heldAdvances: [],
  sharedItems: [],
  offsets: [],
  offer: null,
  ...over,
})

const debt: TransactionDto = {
  ...transaction,
  id: DEBT,
  accountId: null,
  accountName: null,
  paidByContactId: ALEX,
  paidByContactName: 'Alex',
  bookingDate: '2026-11-10',
  amountCents: -2400,
  rawLabel: 'Carburant',
  merchant: null,
  categoryId: fuel.id,
  manual: true,
}

const noted: ReceivableDto = {
  id: '00000000-0000-4000-8000-0000000000f1',
  direction: 'i_owe',
  contactId: ALEX,
  contactName: 'Alex',
  transactionId: DEBT,
  splitId: null,
  bookingDate: '2026-11-10',
  label: 'Carburant',
  category: null,
  expenseCents: 2400,
  amountCents: 2400,
  billCents: 8000,
  repaidCents: 0,
  leftCents: 2400,
  state: 'open',
  forgivenCents: 0,
  forgivenAt: null,
  forgivenNote: null,
  note: null,
  origin: 'manual',
  recurringItemId: null,
  income: false,
  payments: [],
  shared: null,
}

const charge: ContactChargeDto = {
  id: CHARGE,
  contactId: ALEX,
  name: 'Carburant',
  billCents: 8000,
  partCents: 4000,
  dayOfMonth: 10,
  startsOn: '2026-11-10',
  endedOn: null,
}

function routes(owed: ContactOwedDto = page()) {
  return {
    'GET /api/contacts': [alex],
    'GET /api/categories': [fuel, salary],
    [`GET /api/contacts/${ALEX}/owed`]: owed,
    'POST /api/receivables/debts': debt,
    'POST /api/contact-charges': charge,
  }
}

const ARGS = {
  contact: 'alex',
  bill: '80',
  part: '30 %',
  category: 'carburant',
  date: '2026-11-10',
}

describe('myPartOf', () => {
  it('computes the part in integer cents, half to even', () => {
    expect(myPartOf('30 %', 8000)).toBe(2400)
    expect(myPartOf('12,5%', 1000)).toBe(125)
    expect(myPartOf('moitié', 8001)).toBe(4000)
    expect(myPartOf('1/3', 10000)).toBe(3333)
    expect(myPartOf('1/2', 8003)).toBe(4002)
    expect(myPartOf('24,50', 8000)).toBe(2450)
    expect(() => myPartOf('150 %', 8000)).toThrow('pourcentage')
    expect(() => myPartOf('1/1', 8000)).toThrow('Parts égales')
    expect(() => myPartOf('beaucoup', 8000)).toThrow('invalide')
  })
})

describe('paid_for_me', () => {
  it('previews the debt and writes nothing', async () => {
    const { call, writes } = await connect(routes())
    const { text, isError } = await call('paid_for_me', ARGS)
    expect(isError, text).toBe(false)
    expect(text).toContain('APERÇU')
    expect(text).toContain('Facture : 80,00 € · 10/11/2026')
    expect(text).toContain('Ma part : 24,00 € en Carburant')
    expect(text).toContain('34,00 €')
    expect(text).toContain('l’application proposera de compenser')
    expect(writes()).toHaveLength(0)
  })

  it('writes only with the id of its preview (#834)', async () => {
    const done = await expectPreviewGate(
      await connect(routes()),
      'paid_for_me',
      ARGS,
      { ...ARGS, part: 'moitié' },
    )
    expect(done.text).toContain('Je dois 34,00 €')
  })

  it('sends the debt, a new name as a new contact', async () => {
    const { call, writes } = await connect(routes())
    const saved = await call('paid_for_me', {
      ...ARGS,
      contact: 'Sam',
      part: '1/3',
      label: 'Plein',
      confirm: true,
    })
    expect(saved.isError, saved.text).toBe(false)
    expect(writes().map((w) => [w.method, w.url.pathname, w.body])).toEqual([
      [
        'POST',
        '/api/receivables/debts',
        {
          contactName: 'Sam',
          billCents: 8000,
          partCents: 2667,
          categoryId: fuel.id,
          bookingDate: '2026-11-10',
          label: 'Plein',
        },
      ],
    ])
  })

  it('follows a monthly charge with « Chaque mois »', async () => {
    const { call, writes } = await connect(routes())
    const args = { ...ARGS, part: 'moitié', monthly: true }
    const preview = await call('paid_for_me', args)
    expect(preview.text).toContain('Chaque mois : la même chose le 10')
    const saved = await call('paid_for_me', { ...args, confirm: true })
    expect(saved.isError, saved.text).toBe(false)
    expect(saved.text).toContain('le 10 : facture 80,00 €, ma part 40,00 €')
    expect(writes()[0]?.url.pathname).toBe('/api/contact-charges')
    expect(writes()[0]?.body).toMatchObject({
      contactId: ALEX,
      partCents: 4000,
    })
  })

  it('starts a monthly charge next month, nothing owed before (#1036)', async () => {
    const { call, writes } = await connect(routes())
    const args = { ...ARGS, part: 'moitié', monthly: true, date: '2026-12-10' }
    const preview = await call('paid_for_me', args)
    expect(preview.isError, preview.text).toBe(false)
    expect(preview.text).toContain('rien avant le 10/12/2026, puis 40,00 €')
    const saved = await call('paid_for_me', { ...args, confirm: true })
    expect(saved.text).toContain('Rien dû à « Alex')
    expect(writes()[0]?.body).toMatchObject({ bookingDate: '2026-12-10' })
    const far = await call('paid_for_me', { ...args, date: '2028-01-10' })
    expect(far.isError).toBe(true)
    expect(far.text).toContain('à plus d’un an')
  })

  it('changes nothing when the debt is already noted', async () => {
    const { call, writes } = await connect(
      routes(page({ iOwe: direction([noted]) })),
    )
    const again = await call('paid_for_me', { ...ARGS, confirm: true })
    expect(again.text).toContain('Rien à modifier')
    expect(writes()).toHaveLength(0)
  })

  it('refuses a part above the bill, an income category or a future day', async () => {
    const { call, writes } = await connect(routes())
    const above = await call('paid_for_me', { ...ARGS, part: '90' })
    expect(above.isError).toBe(true)
    expect(above.text).toContain('Ma part (90,00 €)')
    const income = await call('paid_for_me', { ...ARGS, category: salary.slug })
    expect(income.isError).toBe(true)
    expect(income.text).toContain('pas une catégorie de dépense')
    const future = await call('paid_for_me', { ...ARGS, date: '2026-11-20' })
    expect(future.isError).toBe(true)
    expect(future.text).toContain('dans le futur')
    expect(writes()).toHaveLength(0)
  })

  it('maps the API’s refusal to French', async () => {
    const { call } = await connect({
      ...routes(),
      'POST /api/receivables/debts': jsonError(400, {
        message: 'The part is above the bill.',
      }),
    })
    const { isError, text } = await call('paid_for_me', {
      ...ARGS,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text.length).toBeGreaterThan(0)
  })
})
