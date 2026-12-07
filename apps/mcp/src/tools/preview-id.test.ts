// #834: the id of a write preview, and which tools need one. Synthetic data.
import { describe, expect, it } from 'vitest'
import { connect } from '../test/mock-api.js'
import {
  PREVIEW_ID_TTL_MS,
  checkPreviewId,
  makePreviewId,
} from './preview-id.js'

const now = new Date('2026-11-14T10:00:00Z')
const later = (ms: number) => new Date(now.getTime() + ms)
const args = { id: 'a1', note: 'cadeau', tags: [{ b: 1, a: 2 }] }

describe('preview id', () => {
  const id = makePreviewId('set_transaction_note', 'caller', args, now)

  it('matches the same tool, caller and arguments, in any key order', () => {
    const reordered = { tags: [{ a: 2, b: 1 }], note: 'cadeau', id: 'a1' }
    expect(
      checkPreviewId('set_transaction_note', 'caller', reordered, id, later(1)),
    ).toBe(true)
    expect(
      checkPreviewId(
        'set_transaction_note',
        'caller',
        { ...args, confirm: true, previewId: id, extra: undefined },
        id,
        now,
      ),
    ).toBe(true)
  })

  it('refuses other arguments, another tool or another caller', () => {
    const check = (tool: string, caller: string, values: object) =>
      checkPreviewId(tool, caller, values as Record<string, unknown>, id, now)
    expect(
      check('set_transaction_note', 'caller', { ...args, note: 'x' }),
    ).toBe(false)
    expect(
      check('set_transaction_note', 'caller', { ...args, tags: [{ a: 2 }] }),
    ).toBe(false)
    expect(check('create_rule', 'caller', args)).toBe(false)
    expect(check('set_transaction_note', 'other', args)).toBe(false)
  })

  it('expires after ten minutes', () => {
    const check = (at: Date) =>
      checkPreviewId('set_transaction_note', 'caller', args, id, at)
    expect(check(later(PREVIEW_ID_TTL_MS - 1000))).toBe(true)
    expect(check(later(PREVIEW_ID_TTL_MS + 1000))).toBe(false)
  })

  it('refuses made-up ids and an expiry pushed later', () => {
    const check = (value: unknown) =>
      checkPreviewId('set_transaction_note', 'caller', args, value, now)
    expect(check(undefined)).toBe(false)
    expect(check(true)).toBe(false)
    expect(check('preview')).toBe(false)
    const [expires, mac] = id.split('.')
    expect(check(`${expires}.${'A'.repeat(22)}`)).toBe(false)
    const pushed = (parseInt(expires ?? '', 36) + 3600).toString(36)
    expect(check(`${pushed}.${mac}`)).toBe(false)
  })
})

describe('tools that need a preview id', () => {
  it('every write tool with confirm takes previewId, except commit_bank_import', async () => {
    const { client } = await connect({})
    const { tools } = await client.listTools()
    const props = (name: string) =>
      Object.keys(
        tools.find((t) => t.name === name)?.inputSchema.properties ?? {},
      )
    const confirming = tools.filter(
      (t) => 'confirm' in (t.inputSchema.properties ?? {}),
    )
    expect(confirming.length).toBeGreaterThan(20)
    for (const tool of confirming)
      expect(props(tool.name), tool.name).toContain('previewId')
    // commit_bank_import's own previewId is preview_bank_import's, required.
    expect(
      tools.find((t) => t.name === 'commit_bank_import')?.inputSchema.required,
    ).toContain('previewId')
    expect(props('search_transactions')).not.toContain('previewId')
  })
})
