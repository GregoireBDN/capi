import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { crossOriginHeaders, serializeCsp } from '../src/lib/security-headers'
import { POLICY_NAME } from '../src/lib/trusted-types'

/**
 * Headers of the static offline page (`public/offline.html`, served by Nitro
 * and precached by the service worker, which replays them when it shows the
 * page). Its inline `<script>` is allowed by its hash, computed from the file at
 * build time; the add screen (#1295) by the app's own precached bundles, with
 * the app's `style-src` and Trusted Types policy (`lib/security-headers.ts`).
 */
export function offlinePageHeaders(
  file = path.resolve(import.meta.dirname, '../public/offline.html'),
): Record<string, string> {
  const html = readFileSync(file, 'utf8')
  return {
    'content-security-policy': serializeCsp({
      'default-src': ["'none'"],
      'script-src': ["'self'", ...inlineHashes(html)],
      // As in the app: the `style` attributes React and Radix write.
      'style-src': ["'self'", "'unsafe-inline'"],
      'font-src': ["'self'"],
      'img-src': ["'self'", 'data:'],
      // Asks whether the server is back.
      'connect-src': ["'self'"],
      'base-uri': ["'none'"],
      'form-action': ["'none'"],
      'frame-ancestors': ["'none'"],
      // Script sinks take only what the app's own policy lets through (#846).
      'require-trusted-types-for': ["'script'"],
      'trusted-types': [POLICY_NAME],
    }),
    'x-frame-options': 'DENY',
    ...crossOriginHeaders(),
  }
}

/** `'sha256-…'` of every inline `<script>` element (none: no source). */
export function inlineHashes(html: string): string[] {
  const open = '<script>'
  const close = '</script>'
  const hashes: string[] = []
  let from = 0
  for (;;) {
    const start = html.indexOf(open, from)
    if (start === -1) break
    const contentStart = start + open.length
    const end = html.indexOf(close, contentStart)
    if (end === -1) break
    const content = html.slice(contentStart, end)
    hashes.push(
      `'sha256-${createHash('sha256').update(content, 'utf8').digest('base64')}'`,
    )
    from = end + close.length
  }
  return hashes
}
