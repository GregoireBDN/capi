import type { Plugin } from 'vite'

const FONT_FILE = /\.(woff2?|ttf|otf|eot)$/i
const DATA_FONT = /url\(\s*["']?data:(font\/|application\/(x-)?font|[^;,)]*woff)/i

/**
 * Vite inlines a file under 4 KB into the stylesheet as a `data:` address,
 * and the pages' policy takes fonts from the site only (`font-src 'self'`,
 * `src/lib/security-headers.ts`): an inlined font is refused on every page
 * (#1755, the stars of hidden amounts). A font stays a file, whatever its
 * size; other small files keep Vite's own limit.
 */
export function keepFontsAsFiles(file: string): boolean | undefined {
  return FONT_FILE.test(file.split('?')[0]) ? false : undefined
}

/** A font written as a `data:` address in a stylesheet, or `null`. */
export function inlinedFont(css: string): string | null {
  const found = DATA_FONT.exec(css)
  return found ? css.slice(found.index, found.index + 60) : null
}

/** Fails the build when a built stylesheet holds a `data:` font. */
export function noInlineFonts(): Plugin {
  return {
    name: 'capi:no-inline-fonts',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'asset' || !name.endsWith('.css')) continue
        const found = inlinedFont(String(chunk.source))
        if (found) {
          this.error(
            `${name} holds a font as a data: address, which font-src 'self' refuses (#1755): ${found}…`,
          )
        }
      }
    },
  }
}
