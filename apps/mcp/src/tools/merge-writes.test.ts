// merge_expected (#1904): the rows proposed, then the preview, then the merge
// with a choice per value that differs. Synthetic data only.
import { describe, expect, it } from 'vitest'
import type {
  MergeCandidatesDto,
  MergePreviewDto,
  MergeValueDto,
} from '../api/types.js'
import { transaction } from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'

const EXPECTED = '00000000-0000-4000-8000-0000000000e1'
const BANK = '00000000-0000-4000-8000-0000000000b1'
const PATH = `/api/transactions/${EXPECTED}/merge`

const expected = {
  id: EXPECTED,
  name: 'Streamfake',
  rawLabel: 'Streamfake',
  bookingDate: '2026-12-05',
  amountCents: -1099,
  categoryId: null,
  categoryName: null,
  categoryColor: null,
  categoryIcon: null,
}
const kept = {
  ...expected,
  id: BANK,
  name: 'Ancien Nom Inventé',
  rawLabel: 'PRLV SEPA ANCIEN NOM INVENTE',
  bookingDate: '2026-12-07',
  sameMerchant: false,
}
const candidates: MergeCandidatesDto = { expected, candidates: [kept] }
const value = (fields: Partial<MergeValueDto>): MergeValueDto => ({
  text: null,
  amountCents: null,
  repaidCents: null,
  direction: null,
  color: null,
  icon: null,
  ...fields,
})
const preview: MergePreviewDto = {
  expected,
  kept,
  takes: [
    {
      field: 'shares',
      values: [
        value({
          text: 'Camille',
          amountCents: 300,
          repaidCents: 100,
          direction: 'owed_to_me',
        }),
      ],
    },
  ],
  conflicts: [
    {
      field: 'category',
      expected: [value({ text: 'Loisirs' })],
      bank: [value({ text: 'Numérique' })],
    },
  ],
  blockedBy: null,
}
const routes = {
  [`GET ${PATH}`]: candidates,
  [`GET ${PATH}/${BANK}`]: preview,
  [`POST ${PATH}`]: { ...transaction, id: BANK },
}

describe('merge_expected', () => {
  it('lists the rows it may be, and writes nothing', async () => {
    const { call, writes } = await connect(routes)
    const { text } = await call('merge_expected', { id: EXPECTED })
    expect(text).toContain(BANK)
    expect(text).toContain('autre nom, même montant')
    expect(text).toContain('demandez au propriétaire')
    expect(writes()).toEqual([])
  })

  it('previews, then merges only with the id of that preview', async () => {
    const { call, rawCall, writes } = await connect(routes)
    const args = { id: EXPECTED, bankId: BANK, keepBank: ['category'] }
    const shown = await call('merge_expected', args)
    expect(shown.text).toMatch(/Partage : .*Camille.* déjà réglé/)
    expect(shown.text).toMatch(/Catégorie \(category\).*Numérique.*\[gardé\]/)
    await rawCall('merge_expected', { ...args, confirm: true })
    expect(writes()).toEqual([])

    const previewId = /([0-9a-z]{1,10}\.[\w-]{22})/.exec(shown.text)?.[1]
    const done = await rawCall('merge_expected', {
      ...args,
      confirm: true,
      previewId,
    })
    expect(done.text).toContain('Fusion faite')
    expect(writes().map((c) => c.body)).toEqual([
      {
        transactionId: BANK,
        choices: [{ field: 'category', keep: 'bank' }],
      },
    ])
  })

  it('refuses a closed month, a row not proposed and an ordinary entry', async () => {
    const closed = await connect({
      ...routes,
      [`GET ${PATH}/${BANK}`]: { ...preview, blockedBy: 'month_closed' },
    })
    const args = { id: EXPECTED, bankId: BANK, confirm: true }
    const refused = await closed.call('merge_expected', args)
    expect(refused).toMatchObject({ isError: true })
    expect(refused.text).toContain('clôturé')
    const other = await closed.call('merge_expected', {
      ...args,
      bankId: EXPECTED,
    })
    expect(other).toMatchObject({ isError: true })
    expect(closed.writes()).toEqual([])
    const ordinary = await connect({
      [`GET ${PATH}`]: jsonError(400, 'Only an expected charge can be merged'),
    })
    expect(
      await ordinary.call('merge_expected', { id: EXPECTED }),
    ).toMatchObject({ isError: true })
  })
})
