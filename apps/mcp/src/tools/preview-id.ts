/**
 * The id of a write tool's preview (#834). `confirm: true` writes only with
 * the `previewId` of a preview of the same tool and the same arguments, made
 * by the same caller less than ten minutes before: an injected instruction
 * cannot write in one call. Stateless (an HMAC keyed per server start), so it
 * works across the remote adapter's per-request servers; a restart only asks
 * for one more preview.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/** How long a preview's id stays valid. */
export const PREVIEW_ID_TTL_MS = 10 * 60 * 1000

const KEY = randomBytes(32)

/** Tools whose `confirm` is tied to something else: `commit_bank_import`
 * takes the id of `preview_bank_import`'s stored preview. */
const OWN_PREVIEW = new Set(['commit_bank_import'])

export const previewIdSchema = z.string().optional()

/** The write tools whose `confirm: true` needs a `previewId`. */
export function needsPreviewId(tool: {
  name: string
  write?: unknown
  inputSchema: Record<string, unknown>
}): boolean {
  return (
    tool.write !== undefined &&
    'confirm' in tool.inputSchema &&
    !OWN_PREVIEW.has(tool.name)
  )
}

/** Keys sorted, `undefined` dropped, `confirm` and `previewId` left out. */
function canonical(value: unknown, top = true): unknown {
  if (Array.isArray(value)) return value.map((v) => canonical(v, false))
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(
        ([key, v]) =>
          v !== undefined &&
          !(top && (key === 'confirm' || key === 'previewId')),
      )
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, v]) => [key, canonical(v, false)])
    return Object.fromEntries(entries)
  }
  return value
}

function mac(
  tool: string,
  callerId: string,
  args: Record<string, unknown>,
  expires: string,
): string {
  return createHmac('sha256', KEY)
    .update(JSON.stringify([tool, callerId, canonical(args), expires]))
    .digest('base64url')
    .slice(0, 22)
}

/** A new id for a preview of `tool` with `args`, valid ten minutes from `now`. */
export function makePreviewId(
  tool: string,
  callerId: string,
  args: Record<string, unknown>,
  now: Date,
): string {
  const expires = Math.ceil(
    (now.getTime() + PREVIEW_ID_TTL_MS) / 1000,
  ).toString(36)
  return `${expires}.${mac(tool, callerId, args, expires)}`
}

/** Whether `previewId` comes from a preview of these arguments, still valid at `now`. */
export function checkPreviewId(
  tool: string,
  callerId: string,
  args: Record<string, unknown>,
  previewId: unknown,
  now: Date,
): boolean {
  if (typeof previewId !== 'string') return false
  const match = /^([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/.exec(previewId)
  if (!match) return false
  const [, expires = '', given = ''] = match
  const expiresMs = parseInt(expires, 36) * 1000
  if (
    !(expiresMs > now.getTime()) ||
    expiresMs > now.getTime() + PREVIEW_ID_TTL_MS + 1000
  )
    return false
  const expected = Buffer.from(mac(tool, callerId, args, expires))
  const actual = Buffer.from(given)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** When a valid `previewId` was made (to the second, never earlier). */
export function previewTime(previewId: string): Date {
  const expires = parseInt(previewId.split('.')[0] ?? '', 36) * 1000
  return new Date(expires - PREVIEW_ID_TTL_MS)
}
