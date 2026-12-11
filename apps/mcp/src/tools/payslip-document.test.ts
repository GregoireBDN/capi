// add_payslip and file_document (#794): a preview without confirm writes
// nothing, confirm writes once, a payslip already there is never replaced,
// a read token gets « lecture seule », the PDF goes only to POST
// /api/documents and no tool reaches another vault route. Synthetic data only.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type {
  PayslipDto,
  PayslipInputDto,
  PayslipPreviewDto,
} from '../api/types.js'
import { checking, livret, streamflix } from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'

const PAYSLIP_ID = '00000000-0000-4000-8000-0000000000a1'
const ROW_ID = '00000000-0000-4000-8000-0000000000b1'
const DOC_ID = '00000000-0000-4000-8000-0000000000d1'

const bankRow = {
  id: ROW_ID,
  bookingDate: '2026-11-28',
  amountCents: 185_000,
  label: 'VIR SALAIRE EMPLOYEUR TEST',
  accountId: checking.id,
}

const args = {
  month: '2026-11',
  employer: '  Employeur   Test  ',
  gross: '2 400,00',
  netBeforeTax: '1 900,00',
  incomeTax: '50',
  netPaid: '1 850,00',
  netTaxable: '1 950,10',
  paidOn: '2026-11-28',
}

const expectedInput: PayslipInputDto = {
  payMonth: '2026-11',
  employer: 'Employeur Test',
  grossCents: 240_000,
  netBeforeTaxCents: 190_000,
  incomeTaxCents: 5_000,
  netPaidCents: 185_000,
  netTaxableCents: 195_010,
  paidOn: '2026-11-28',
}

function preview(
  overrides: Partial<PayslipPreviewDto> = {},
): PayslipPreviewDto {
  return {
    existingId: null,
    warnings: [],
    proposedTransaction: bankRow,
    ...overrides,
  }
}

function payslipRoutes(
  answer: PayslipPreviewDto = preview(),
  create?: Response,
) {
  return {
    'POST /api/payslips/preview': answer,
    'POST /api/payslips': (_url: URL, body: unknown) =>
      create ??
      ({
        id: PAYSLIP_ID,
        ...(body as PayslipInputDto),
        transaction: (body as { transactionId?: string }).transactionId
          ? bankRow
          : null,
        proposedTransaction: null,
        lines: [],
        incomeTaxRate: null,
        employerChargesCents: null,
        employerCostCents: null,
      } satisfies PayslipDto),
  }
}

describe('add_payslip', () => {
  it('previews without writing, in euros, with the bank row it would link', async () => {
    const { call, calls, writes } = await connect(payslipRoutes())
    const { text, isError } = await call('add_payslip', args)
    expect(isError).toBe(false)
    expect(writes()).toHaveLength(0)
    expect(calls[0]?.body).toEqual(expectedInput)
    expect(text).toContain('APERÇU')
    expect(text).toContain('novembre 2026')
    expect(text).toContain('« Employeur Test »')
    expect(text).toMatch(/Net payé : 1\s850,00\s€/)
    expect(text).toContain('« VIR SALAIRE EMPLOYEUR TEST »')
    expect(text).toContain('confirm: true')
  })

  it('creates it once with confirm, linked to the proposed row', async () => {
    const { call, writes } = await connect(payslipRoutes())
    const { text, isError } = await call('add_payslip', {
      ...args,
      confirm: true,
    })
    expect(isError).toBe(false)
    expect(writes()).toHaveLength(1)
    expect(writes()[0]?.body).toEqual({
      ...expectedInput,
      transactionId: ROW_ID,
    })
    expect(text).toContain(`id ${PAYSLIP_ID}`)
    expect(text).toContain('file_document')
  })

  it('never replaces a payslip already there', async () => {
    const { call, writes } = await connect(
      payslipRoutes(preview({ existingId: PAYSLIP_ID })),
    )
    const { text } = await call('add_payslip', { ...args, confirm: true })
    expect(writes()).toHaveLength(0)
    expect(text).toMatch(/existe déjà/)
  })

  it('says what does not add up', async () => {
    const { call } = await connect(
      payslipRoutes(preview({ warnings: ['net_does_not_add_up'] })),
    )
    const { text } = await call('add_payslip', args)
    expect(text).toMatch(/titres-restaurant/)
  })

  it('refuses amounts that are not euros before any call', async () => {
    const { call, calls } = await connect(payslipRoutes())
    const { text, isError } = await call('add_payslip', {
      ...args,
      gross: '2400.123',
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/Salaire brut/)
    expect(calls).toHaveLength(0)
  })

  it('says « lecture seule » with a read token', async () => {
    const { call } = await connect(payslipRoutes(preview(), jsonError(403, {})))
    const { text, isError } = await call('add_payslip', {
      ...args,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/lecture seule/)
  })
})

describe('file_document', () => {
  const PDF = Buffer.from(
    '%PDF-1.4\n% SYNTHETIC PAYSLIP\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n',
    'latin1',
  )
  const dir = mkdtempSync(join(tmpdir(), 'capi-mcp-doc-'))
  const path = join(dir, 'fiche.pdf')
  writeFileSync(path, PDF)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const routes = (answer: unknown = { id: DOC_ID, duplicate: false }) => ({
    'GET /api/accounts': [checking, livret],
    'POST /api/documents': answer,
  })
  const base = {
    kind: 'payslip',
    title: 'Fiche de paie novembre 2026',
    month: '2026-11',
  }

  it('previews without sending the PDF', async () => {
    const { call, calls } = await connect(routes())
    const { text, isError } = await call('file_document', {
      ...base,
      contentBase64: PDF.toString('base64'),
    })
    expect(isError).toBe(false)
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
    expect(text).toContain('APERÇU')
    expect(text).toContain('novembre 2026')
    expect(text).toMatch(/ni Capi ni Claude/)
  })

  it('files it only with the id of its preview (#834)', async () => {
    const args = { ...base, contentBase64: PDF.toString('base64') }
    await expectPreviewGate(await connect(routes()), 'file_document', args, {
      ...args,
      title: 'Autre fiche',
    })
  })

  it('files it once with confirm, as multipart, with its month', async () => {
    const { call, calls } = await connect(routes())
    const { text, isError } = await call('file_document', {
      ...base,
      account: 'Compte courant',
      filePath: path,
      confirm: true,
    })
    expect(isError).toBe(false)
    const sent = calls.filter((c) => c.method !== 'GET')
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url.pathname).toBe('/api/documents')
    const form = sent[0]?.body as FormData
    expect(form.get('kind')).toBe('payslip')
    expect(form.get('accountId')).toBe(checking.id)
    expect(form.get('periodStart')).toBe('2026-11-01')
    expect(form.get('periodEnd')).toBe('2026-11-30')
    const file = form.get('file') as Blob
    expect(Buffer.from(await file.arrayBuffer()).equals(PDF)).toBe(true)
    expect(text).toMatch(/rangé dans le coffre-fort/)
  })

  it('files a cancellation proof on its subscription (#948)', async () => {
    const ended = { ...streamflix, endedOn: '2026-11-30', ended: true }
    const { call, calls } = await connect({
      ...routes(),
      'GET /api/recurring': [ended],
    })
    const args = {
      kind: 'cancellation',
      title: 'Résiliation Streamflix',
      subscription: 'streamflix',
      contentBase64: PDF.toString('base64'),
    }
    const shown = await call('file_document', args)
    expect(shown.isError).toBe(false)
    expect(shown.text).toContain('résilié le')
    const filed = await call('file_document', { ...args, confirm: true })
    expect(filed.isError).toBe(false)
    const form = calls.find((c) => c.method === 'POST')?.body as FormData
    expect(form.get('kind')).toBe('cancellation')
    expect(form.get('recurringItemId')).toBe(streamflix.id)

    // A proof needs its subscription, and only a proof names one.
    const without = await call('file_document', {
      ...args,
      subscription: undefined,
    })
    expect(without.isError).toBe(true)
    const wrong = await call('file_document', { ...args, kind: 'other' })
    expect(wrong.isError).toBe(true)
  })

  it('refuses what is not a PDF and both sources at once', async () => {
    const { call, calls } = await connect(routes())
    const notPdf = await call('file_document', {
      ...base,
      contentBase64: Buffer.from('hello').toString('base64'),
      confirm: true,
    })
    expect(notPdf.isError).toBe(true)
    expect(notPdf.text).toMatch(/pas un PDF/)
    const both = await call('file_document', {
      ...base,
      filePath: path,
      contentBase64: PDF.toString('base64'),
    })
    expect(both.isError).toBe(true)
    expect(calls).toHaveLength(0)
  })

  it('says the vault is not ready when the owner has no key yet', async () => {
    const { call } = await connect(
      routes(jsonError(423, { message: 'No data key' })),
    )
    const { text, isError } = await call('file_document', {
      ...base,
      contentBase64: PDF.toString('base64'),
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toMatch(/mot de passe/)
  })

  it('no tool lists, opens or changes a vault document', async () => {
    const { client } = await connect({})
    const { tools } = await client.listTools()
    const vault = tools.filter((t) => /document|vault|coffre/i.test(t.name))
    expect(vault.map((t) => t.name)).toEqual(['file_document'])
  })
})
