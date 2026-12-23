/**
 * Recolours the illustrations of the error screens (`public/errors/`, #1296)
 * with the primary colour of each theme, read from `DESIGN.md`.
 *
 *   node scripts/error-art.mjs          # after the primary colour changed
 *
 * `<name>.svg` is the light image and the source; `<name>-dark.svg` is
 * generated from it. The colour in use is kept on the root element
 * (`data-primary`), so the script finds what to replace the next time.
 * `src/components/errors/error-art.test.ts` fails when an image is behind.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(import.meta.dirname, '../../..')
export const ART_DIR = path.resolve(import.meta.dirname, '../public/errors')

/** The primary colour of both themes, from the tokens of `DESIGN.md`. */
export function primaryColors() {
  const design = readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8')
  const [light, dark] = [
    ...design.matchAll(/^ {4}primary: '(#[0-9a-f]{6})'$/gm),
  ].map((match) => match[1])
  if (!light || !dark) throw new Error('No primary colour found in DESIGN.md')
  return { light, dark }
}

/** `svg` with its primary colour replaced by `color`. */
export function recolor(svg, color) {
  const current = /data-primary="(#[0-9a-f]{6})"/.exec(svg)?.[1]
  if (!current) throw new Error('No data-primary on this image')
  return svg.replaceAll(current, color)
}

/** Names of the images, without their extension or their dark variant. */
export function artNames() {
  return readdirSync(ART_DIR)
    .filter((file) => file.endsWith('.svg') && !file.endsWith('-dark.svg'))
    .map((file) => file.slice(0, -'.svg'.length))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { light, dark } = primaryColors()
  for (const name of artNames()) {
    const file = path.join(ART_DIR, `${name}.svg`)
    const svg = readFileSync(file, 'utf8')
    writeFileSync(file, recolor(svg, light))
    writeFileSync(path.join(ART_DIR, `${name}-dark.svg`), recolor(svg, dark))
  }
}
