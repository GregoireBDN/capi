import { describe, expect, it } from 'vitest'

import {
  OAUTH_CLIENT_NAME_MAX_LENGTH,
  OAUTH_DEFAULT_CLIENT_NAME,
} from './oauth.constants'
import { cleanClientName } from './oauth.service'

// Every invisible character is written as an escape: raw ones are flagged by
// Semgrep and hard to review.
describe('cleanClientName (#835)', () => {
  it.each([
    ['bidirectional override', 'Claude\u202Eofficiel', 'Claudeofficiel'],
    ['zero-width space', 'Cl\u200Baude', 'Claude'],
    ['bidirectional isolates', '\u2066Claude\u2069 \u2067x\u2068', 'Claude x'],
    ['embeddings and marks', '\u202AClaude\u202C\u200E\u200F', 'Claude'],
    [
      'joiners, BOM, soft hyphen',
      'C\u200Cl\u200Da\u2060u\uFEFFd\u00ADe',
      'Claude',
    ],
    ['tag characters', 'Claude\u{E0041}\u{E007F}', 'Claude'],
    ['Hangul filler and braille blank', 'Claude\u3164\u2800\uFFA0', 'Claude'],
    ['combining grapheme joiner', 'Cla\u034Fude', 'Claude'],
    ['lone surrogate', 'Claude\uD800', 'Claude'],
    ['control characters', 'Cl\u0000au\u007Fde\u0085', 'Claude'],
  ])('removes %s', (_, raw, expected) => {
    expect(cleanClientName(raw)).toBe(expected)
  })

  it('turns line breaks, tabs and runs of spaces into one space', () => {
    expect(
      cleanClientName('  Claude\n\tby\u2028Anthropic \u00A0\u3000 x  '),
    ).toBe('Claude by Anthropic x')
  })

  it('keeps accents, emoji and other scripts', () => {
    expect(cleanClientName('Équipe café 🐐 日本語')).toBe(
      'Équipe café 🐐 日本語',
    )
    // A zero-width joiner inside an emoji sequence goes: the parts stay.
    expect(cleanClientName('👩\u200D💻')).toBe('👩💻')
  })

  it('falls back to the default name when nothing visible is left', () => {
    expect(cleanClientName('\u202E\u200B \u2066')).toBe(
      OAUTH_DEFAULT_CLIENT_NAME,
    )
    expect(cleanClientName(42)).toBe(OAUTH_DEFAULT_CLIENT_NAME)
    expect(cleanClientName(undefined)).toBe(OAUTH_DEFAULT_CLIENT_NAME)
  })

  it('cuts to the maximum length without splitting a character', () => {
    expect(cleanClientName('x'.repeat(100_000))).toHaveLength(
      OAUTH_CLIENT_NAME_MAX_LENGTH,
    )
    const cut = cleanClientName('🐐'.repeat(OAUTH_CLIENT_NAME_MAX_LENGTH + 5))
    expect(Array.from(cut)).toHaveLength(OAUTH_CLIENT_NAME_MAX_LENGTH)
    expect(cut).not.toMatch(/\p{Cs}/u)
  })
})
