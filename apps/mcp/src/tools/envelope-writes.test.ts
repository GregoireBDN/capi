// create_envelope and add_to_envelope (#518, attaching with #537): a preview without confirm
// writes nothing, confirm writes once, more than « libre » is refused before
// any write, a read token gets « lecture seule ». Synthetic data only.
import { describe, expect, it } from 'vitest'
import type {
  AccountEnvelopesDto,
  EnvelopeSummaryDto,
  TransactionDto,
} from '../api/types.js'
import { checking, livret, transaction } from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'

const JAPAN_ID = '00000000-0000-4000-8000-0000000000e1'

function envelope(
  overrides: Partial<EnvelopeSummaryDto> = {},
): EnvelopeSummaryDto {
  return {
    id: JAPAN_ID,
    name: 'Voyage Japon',
    icon: null,
    color: null,
    targetCents: 240_000,
    dueDate: '2027-06-15',
    archived: false,
    categoryIds: [],
    totalCents: 30_000,
    paidCents: 0,
    putAsideCents: 30_000,
    accounts: [
      { accountId: livret.id, accountName: livret.name, amountCents: 30_000 },
    ],
    plan: {
      remainingCents: 210_000,
      progressRatio: 0.125,
      reached: false,
      monthsLeft: 7,
      targetDatePassed: false,
      requiredMonthlyCents: 30_000,
    },
    estimate: null,
    ...overrides,
  }
}

function accountSplit(
  accountId: string,
  allocatedCents: number,
  balanceCents = 500_000,
  envelopes: AccountEnvelopesDto['envelopes'] = [],
): AccountEnvelopesDto {
  return {
    accountId,
    balanceCents,
    balanceDate: '2026-11-10',
    envelopes,
    allocatedCents,
    freeCents: balanceCents - allocatedCents,
    shortfallCents: 0,
    splitKey: [],
    freeBasisPoints: 10_000,
  }
}

/** A fake envelopes API: `list` holds the envelopes and grows on create. */
function envelopesApi(list: EnvelopeSummaryDto[] = [], status?: number) {
  return {
    'GET /api/accounts': [checking, livret],
    'GET /api/envelopes': () => list,
    [`GET /api/accounts/${livret.id}/envelopes`]: accountSplit(
      livret.id,
      100_000,
    ),
    [`GET /api/accounts/${checking.id}/envelopes`]: accountSplit(
      checking.id,
      0,
      123_456,
    ),
    'POST /api/envelopes': () => {
      if (status) return jsonError(status, { message: 'Refusé' })
      const created = envelope()
      list.push(created)
      return created
    },
    [`PUT /api/envelopes/${JAPAN_ID}/estimate`]: (
      _url: URL,
      body: { lines: { label: string; amountCents: number }[] },
    ) => {
      const sum = body.lines.reduce((t, l) => t + l.amountCents, 0)
      return envelope({
        targetCents: sum,
        estimate: {
          lines: body.lines.map((l, i) => ({
            id: `00000000-0000-4000-8000-00000000000${i}`,
            icon: null,
            paidCents: 0,
            payments: [],
            ...l,
          })),
          marginBp: null,
          marginCents: 0,
          totalCents: sum,
          paidCents: 0,
          paidOutsideCents: 0,
        },
      })
    },
    [`POST /api/envelopes/${JAPAN_ID}/top-up`]: (
      _url: URL,
      body: { amountCents: number },
    ) =>
      status
        ? jsonError(status, { message: 'Refusé' })
        : accountSplit(livret.id, 100_000 + body.amountCents, 500_000, [
            {
              envelopeId: JAPAN_ID,
              name: 'Voyage Japon',
              icon: null,
              color: null,
              archived: false,
              amountCents: 30_000 + body.amountCents,
              shareOfBalance: null,
            },
          ]),
  }
}

const CREATE = {
  name: 'Voyage Japon',
  target: '2 400',
  dueDate: '2027-06-15',
  start: [{ account: 'Livret A', amount: '300' }],
}

describe('create_envelope', () => {
  it('previews « libre » before → after and writes nothing', async () => {
    const { call, writes } = await connect(envelopesApi())
    const { text, isError } = await call('create_envelope', CREATE)
    expect(isError).toBe(false)
    expect(text).toContain('APERÇU')
    expect(text).toContain(
      'Enveloppe « Voyage Japon » · objectif 2 400,00 € · pour le 15/06/2027',
    )
    expect(text).toMatch(
      /Livret A : 300,00 € mis de côté · « libre » 4 000,00 € → 3 700,00 € \(solde inchangé : 5 000,00 €\)/,
    )
    expect(writes()).toHaveLength(0)
  })

  it('creates it once with confirm, then refuses a second one with the same name', async () => {
    const list: EnvelopeSummaryDto[] = []
    const { call, writes } = await connect(envelopesApi(list))
    const { text } = await call('create_envelope', { ...CREATE, confirm: true })
    expect(text).toContain(
      'Enveloppe créée (aucun solde ni statistique ne change)',
    )
    expect(text).toContain('- Voyage Japon : 300,00 € sur 2 400,00 €')
    expect(writes()).toHaveLength(1)
    expect(writes()[0]?.body).toEqual({
      name: 'Voyage Japon',
      targetCents: 240_000,
      dueDate: '2027-06-15',
      start: [{ accountId: livret.id, amountCents: 30_000 }],
    })

    const again = await call('create_envelope', {
      ...CREATE,
      name: 'voyage japon',
      confirm: true,
    })
    expect(again.text).toContain('existe déjà')
    expect(again.text).toContain('add_to_envelope')
    expect(writes()).toHaveLength(1)
  })

  it('refuses more than « libre » and bad amounts before any write', async () => {
    const { call, writes } = await connect(envelopesApi())
    for (const args of [
      { ...CREATE, start: [{ account: 'Livret A', amount: '4 000,01' }] },
      { ...CREATE, target: '-50' },
      { ...CREATE, target: '0' },
      {
        ...CREATE,
        start: [
          { account: 'Livret A', amount: '10' },
          { account: 'livret a', amount: '20' },
        ],
      },
    ]) {
      const { text, isError } = await call('create_envelope', {
        ...args,
        confirm: true,
      })
      expect(isError, JSON.stringify(args)).toBe(true)
      expect(text).toContain("Rien n'a été modifié")
    }
    expect(writes()).toHaveLength(0)
  })

  it('explains that a read token cannot create', async () => {
    const { call } = await connect(envelopesApi([], 403))
    const { text, isError } = await call('create_envelope', {
      ...CREATE,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/lecture seule.*Rien n'a été modifié/s)
  })
})

describe('create_envelope with an estimate (#940)', () => {
  const ESTIMATE = {
    lines: [
      { label: 'Refuges', amount: '395' },
      { label: 'Voiture', amount: '215' },
    ],
    margin: '10',
  }

  it('previews the lines and the target they make, then creates it with them', async () => {
    const { call, writes } = await connect(envelopesApi([]))
    const preview = await call('create_envelope', {
      name: 'Montagne',
      estimate: ESTIMATE,
    })
    expect(preview.text).toContain(
      'Estimation : « Refuges » 395,00 €, « Voiture » 215,00 €, marge 10 % 61,00 € (total 671,00 €) = objectif',
    )
    expect(writes()).toHaveLength(0)
    await call('create_envelope', {
      name: 'Montagne',
      estimate: ESTIMATE,
      confirm: true,
    })
    expect(writes()[0]?.body).toEqual({
      name: 'Montagne',
      estimate: {
        lines: [
          { label: 'Refuges', amountCents: 39_500 },
          { label: 'Voiture', amountCents: 21_500 },
        ],
        marginBp: 1_000,
      },
      start: [],
    })
  })

  it('refuses a target beside lines, and a bad margin, before any write', async () => {
    const { call, writes } = await connect(envelopesApi([]))
    for (const args of [
      { name: 'Montagne', target: '1 000', estimate: ESTIMATE },
      { name: 'Montagne', estimate: { ...ESTIMATE, margin: '-5' } },
      {
        name: 'Montagne',
        estimate: { lines: [{ label: ' ', amount: '10' }] },
      },
    ]) {
      const { text, isError } = await call('create_envelope', {
        ...args,
        confirm: true,
      })
      expect(isError, JSON.stringify(args)).toBe(true)
      expect(text).toContain("Rien n'a été modifié")
    }
    expect(writes()).toHaveLength(0)
  })

  it('replaces the estimate of an existing envelope only with its preview id', async () => {
    const session = await connect(envelopesApi([envelope()]))
    const args = {
      name: 'voyage japon',
      estimate: { lines: [{ label: 'Avion', amount: '900' }] },
    }
    const preview = await session.call('create_envelope', args)
    expect(preview.text).toContain(
      'Avant : objectif 2 400,00 €, sans estimation',
    )
    expect(preview.text).toContain(
      'Après : Estimation : « Avion » 900,00 € (total 900,00 €) = objectif',
    )
    const done = await expectPreviewGate(session, 'create_envelope', args, {
      ...args,
      estimate: { lines: [{ label: 'Avion', amount: '950' }] },
    })
    expect(done.text).toContain('Estimation enregistrée')
    expect(session.writes()[0]).toMatchObject({
      method: 'PUT',
      body: {
        lines: [{ label: 'Avion', amountCents: 90_000 }],
        marginBp: null,
      },
    })
  })
})

describe('add_to_envelope', () => {
  const ADD = { envelope: 'japon', account: 'Livret A', amount: '200' }

  it('previews what the envelope holds and « libre », writing nothing', async () => {
    const { call, writes } = await connect(envelopesApi([envelope()]))
    const { text } = await call('add_to_envelope', ADD)
    expect(text).toContain('APERÇU')
    expect(text).toContain('« Voyage Japon » sur Livret A : 0,00 € → 200,00 €')
    expect(text).toContain('« libre » 4 000,00 € → 3 800,00 €')
    expect(writes()).toHaveLength(0)
  })

  it('adds only with the id of its preview (#834)', async () => {
    await expectPreviewGate(
      await connect(envelopesApi([envelope()])),
      'add_to_envelope',
      ADD,
      { ...ADD, amount: '201' },
    )
  })

  it('adds from « libre » with confirm, through the top-up route only', async () => {
    const { call, writes } = await connect(envelopesApi([envelope()]))
    const { text } = await call('add_to_envelope', { ...ADD, confirm: true })
    expect(text).toContain(
      '200,00 € ajoutés à « Voyage Japon » sur Livret A : 500,00 € y sont mis de côté, « libre » 3 800,00 € (solde inchangé).',
    )
    expect(writes().map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      `POST /api/envelopes/${JAPAN_ID}/top-up`,
    ])
    expect(writes()[0]?.body).toEqual({
      accountId: livret.id,
      amountCents: 20_000,
    })
  })

  it('refuses an unknown envelope or more than « libre »', async () => {
    const { call, writes } = await connect(envelopesApi([envelope()]))
    const unknown = await call('add_to_envelope', {
      ...ADD,
      envelope: 'Voiture',
      confirm: true,
    })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toContain('introuvable')
    const tooMuch = await call('add_to_envelope', {
      ...ADD,
      amount: '4 000,01',
      confirm: true,
    })
    expect(tooMuch.isError).toBe(true)
    expect(tooMuch.text).toContain('4 000,00 € « libre »')
    expect(writes()).toHaveLength(0)
  })

  it('explains that a read token cannot add', async () => {
    const { call } = await connect(envelopesApi([envelope()], 403))
    const { text, isError } = await call('add_to_envelope', {
      ...ADD,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/lecture seule.*Rien n'a été modifié/s)
  })
})

describe('add_to_envelope with transaction (#537)', () => {
  const HOTEL_ID = '00000000-0000-4000-8000-0000000000a1'
  const hotel: TransactionDto = {
    ...transaction,
    id: HOTEL_ID,
    amountCents: -71_500,
    rawLabel: 'HOTEL FICTIF',
    accountId: livret.id,
    accountName: livret.name,
  }
  const moveOut: TransactionDto = {
    ...hotel,
    amountCents: -50_000,
    rawLabel: 'VIR VERS COURANT TEST',
    kind: 'transfer',
    categoryId: null,
    category: null,
    counterpartAccountId: checking.id,
    counterpartAccountName: checking.name,
  }
  const held = [
    {
      envelopeId: JAPAN_ID,
      name: 'Voyage Japon',
      icon: null,
      color: null,
      archived: false,
      amountCents: 30_000,
      shareOfBalance: null,
    },
  ]

  function attachApi(t: TransactionDto, status?: number) {
    return {
      ...envelopesApi([envelope()]),
      'GET /api/transactions': { items: [t], total: 1, page: 1, limit: 100 },
      [`GET /api/accounts/${livret.id}/envelopes`]: accountSplit(
        livret.id,
        100_000,
        500_000,
        held,
      ),
      [`POST /api/envelopes/${JAPAN_ID}/transactions`]: (
        _url: URL,
        body: { amountCents: number },
      ) =>
        status
          ? jsonError(status, { message: 'Refusé' })
          : { ...envelope(), totalCents: 30_000 - body.amountCents },
    }
  }

  const PAY = { envelope: 'japon', transaction: HOTEL_ID }

  it('previews what the envelope pays, « libre » and the budget, writing nothing', async () => {
    const { call, writes } = await connect(attachApi(hotel))
    const { text, isError } = await call('add_to_envelope', PAY)
    expect(isError).toBe(false)
    expect(text).toContain('APERÇU')
    expect(text).toContain(
      '« Voyage Japon » paie 300,00 € de 03/11/2026 · -715,00 € · « HOTEL FICTIF » · Livret A',
    )
    expect(text).toContain(
      '- Livret A : « Voyage Japon » 300,00 € → 0,00 € · « libre » 4 000,00 € → 4 300,00 € (solde inchangé)',
    )
    expect(text).toContain(
      "- Budget de novembre 2026 : 300,00 € payés par l'enveloppe s'ajoutent à Courses",
    )
    expect(text).toContain('Aucun solde, statistique ni patrimoine ne change.')
    expect(writes()).toHaveLength(0)
  })

  it('attaches with confirm through the attach route, with the previewed amount', async () => {
    const { call, writes } = await connect(attachApi(hotel))
    const { text } = await call('add_to_envelope', {
      ...PAY,
      amount: '200',
      confirm: true,
    })
    expect(text).toContain('Fait : « Voyage Japon » a payé 200,00 €')
    expect(text).toContain('il y reste 100,00 € en tout')
    expect(writes().map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      `POST /api/envelopes/${JAPAN_ID}/transactions`,
    ])
    expect(writes()[0]?.body).toEqual({
      transactionId: HOTEL_ID,
      amountCents: 20_000,
    })
  })

  it('changes nothing when the envelope already pays it', async () => {
    const { call, writes } = await connect(
      attachApi({
        ...hotel,
        envelopeId: JAPAN_ID,
        envelopeAmountCents: -30_000,
      }),
    )
    const { text, isError } = await call('add_to_envelope', {
      ...PAY,
      confirm: true,
    })
    expect(isError).toBe(false)
    expect(text).toContain('paie déjà 300,00 €')
    expect(text).toContain("rien n'a changé")
    expect(writes()).toHaveLength(0)
  })

  it('carries a transfer out to its other account', async () => {
    const { call } = await connect(attachApi(moveOut))
    const { text } = await call('add_to_envelope', PAY)
    expect(text).toContain('« Voyage Japon » suit 300,00 €')
    expect(text).toContain(
      '- Compte courant : « Voyage Japon » 0,00 € → 300,00 € · « libre » 1 234,56 € → 934,56 € (solde inchangé)',
    )
    expect(text).not.toContain('Budget')
  })

  it('keeps to the owner’s part of a shared expense', async () => {
    const shared: TransactionDto = {
      ...hotel,
      amountCents: -20_000,
      shares: [
        {
          id: '00000000-0000-4000-8000-0000000000b1',
          direction: 'owed_to_me',
          contactId: '00000000-0000-4000-8000-0000000000b2',
          contactName: 'Ami Test',
          splitId: null,
          amountCents: 15_000,
          repaidCents: 0,
          forgivenCents: 0,
          billCents: null,
          origin: 'manual',
          state: 'open',
        },
      ],
    }
    const { call, writes } = await connect(attachApi(shared))
    const preview = await call('add_to_envelope', PAY)
    expect(preview.text).toContain('« Voyage Japon » paie 50,00 €')
    const tooMuch = await call('add_to_envelope', {
      ...PAY,
      amount: '60',
      confirm: true,
    })
    expect(tooMuch.isError).toBe(true)
    expect(tooMuch.text).toContain('votre part de la dépense (50,00 €)')
    expect(writes()).toHaveLength(0)
  })

  it('refuses more than the envelope holds, an income, or an account, before any write', async () => {
    const cases: [TransactionDto, Record<string, unknown>, string][] = [
      [hotel, { amount: '300,01' }, "n'a que 300,00 € sur Livret A"],
      [
        { ...hotel, amountCents: 250_000, kind: 'income' },
        {},
        "ne paie qu'une dépense ou un virement sortant",
      ],
      [hotel, { account: 'Livret A' }, 'retirez account'],
    ]
    for (const [t, extra, message] of cases) {
      const { call, writes } = await connect(attachApi(t))
      const { text, isError } = await call('add_to_envelope', {
        ...PAY,
        ...extra,
        confirm: true,
      })
      expect(isError, message).toBe(true)
      expect(text).toContain(message)
      expect(text).toContain("Rien n'a été modifié")
      expect(writes()).toHaveLength(0)
    }
  })

  it('explains that a read token cannot attach', async () => {
    const { call } = await connect(attachApi(hotel, 403))
    const { text, isError } = await call('add_to_envelope', {
      ...PAY,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/lecture seule.*Rien n'a été modifié/s)
  })
})
