import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ART_DIR,
  artNames,
  primaryColors,
  recolor,
} from '../../../scripts/error-art.mjs'
import { ERROR_TITLES } from './error-kind'

const read = (file: string) => readFileSync(path.join(ART_DIR, file), 'utf8')

describe('error illustrations', () => {
  it('has one image per kind of error', () => {
    expect(artNames().sort()).toEqual(Object.keys(ERROR_TITLES).sort())
  })

  // Behind the tokens: run `node scripts/error-art.mjs`.
  it.each(artNames())(
    '%s follows the primary colour of both themes',
    (name) => {
      const { light, dark } = primaryColors()
      const svg = read(`${name}.svg`)
      expect(svg).toContain(`data-primary="${light}"`)
      expect(read(`${name}-dark.svg`)).toBe(recolor(svg, dark))
    },
  )

  it('carries no script and loads nothing from outside', () => {
    for (const name of artNames()) {
      expect(read(`${name}.svg`)).not.toMatch(
        /<script|<foreignObject|\son\w+=|href="(?!#)|url\((?!#)/i,
      )
    }
  })
})
