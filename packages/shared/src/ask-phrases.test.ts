import { describe, expect, it } from 'vitest'
import { ASSISTANTS } from './assistants'
import {
  askLabel,
  askLinks,
  askModule,
  askText,
  isAskPhrase,
  ownAskLink,
  ownAskText,
} from './ask-phrases'
import type { AskContext, AskPhraseId } from './ask-phrases'

const ALL: AskPhraseId[] = [
  'month-review',
  'import',
  'import-pdf',
  'read-file',
  'spending',
  'pea',
  'investments',
  'trip',
  'owed',
]

/** Contexts a page could pass, the bad ones included (synthetic). */
const CONTEXTS: AskContext[] = [
  {},
  { month: '2026-11' },
  { month: '1 234,56 €' },
  { month: '-12345' },
  { month: 'FR76 3000 6000' },
]

/** A 4-digit year is the only figure a question may hold. */
const SAFE = /^[^0-9€$£%]*(?:\b(?:19|20)\d\d\b[^0-9€$£%]*)?$/u

describe('ask phrases (#1059)', () => {
  it('never puts an amount, a balance or another figure in a question or a link', () => {
    for (const id of ALL) {
      for (const context of CONTEXTS) {
        const text = askText(id, context)
        expect(text, `${id} ${JSON.stringify(context)}`).toMatch(SAFE)
        expect(text).toContain('Capi')
        for (const { id: assistant } of ASSISTANTS) {
          for (const link of askLinks(assistant, text, { mac: true })) {
            const [, query] = link.href.split('?')
            expect(query).toBe(`q=${encodeURIComponent(text)}`)
          }
        }
      }
    }
  })

  it('names the page’s month, and only a real month', () => {
    expect(askText('month-review', { month: '2026-11' })).toBe(
      'Où est parti mon argent en novembre 2026\u00a0? Regarde dans Capi.',
    )
    expect(askText('month-review', { month: '1 234,56 €' })).toBe(
      'Où est parti mon argent le mois dernier\u00a0? Regarde dans Capi.',
    )
  })

  it('opens Claude on claude.ai, the Mac app on a Mac, ChatGPT; Gemini is copied', () => {
    const text = 'Qui me doit quoi dans Capi\u00a0?'
    expect(askLinks('claude', text).map((link) => link.href)).toEqual([
      'https://claude.ai/new?q=Qui%20me%20doit%20quoi%20dans%20Capi%C2%A0%3F',
    ])
    expect(askLinks('claude', text, { mac: true })[1]?.href).toBe(
      'claude://claude.ai/new?q=Qui%20me%20doit%20quoi%20dans%20Capi%C2%A0%3F',
    )
    expect(askLinks('chatgpt', text)[0]?.href).toBe(
      'https://chatgpt.com/?q=Qui%20me%20doit%20quoi%20dans%20Capi%C2%A0%3F',
    )
    expect(askLinks('gemini', text)).toEqual([])
  })

  it('opens the user’s own question in the assistant they connected', () => {
    expect(ownAskText('Est-ce que je mange trop cher\u00a0?')).toBe(
      'Est-ce que je mange trop cher\u00a0? Regarde dans Capi.',
    )
    expect(ownAskText(' compare mes années ')).toBe(
      'compare mes années. Regarde dans Capi.',
    )
    expect(ownAskText('que penses-tu de mon budget Capi')).toBe(
      'que penses-tu de mon budget Capi',
    )
    expect(ownAskLink('pourquoi ?', ['chatgpt', 'claude'])).toMatchObject({
      label: 'Claude',
      href: 'https://claude.ai/new?q=pourquoi%20%3F%20Regarde%20dans%20Capi.',
    })
    expect(ownAskLink('pourquoi ?', ['gemini', 'chatgpt'])?.label).toBe(
      'ChatGPT',
    )
    expect(ownAskLink('pourquoi ?', [])).toBeNull()
    expect(ownAskLink('pourquoi ?', ['gemini'])).toBeNull()
  })

  it('gives each shortcut a label and its module', () => {
    const PAGE_PHRASES = [
      'month-review',
      'import',
      'spending',
      'pea',
      'trip',
      'owed',
    ] as const
    expect(PAGE_PHRASES.map(askLabel)).toEqual([
      'Où est parti mon argent\u00a0?',
      'Importer un relevé',
      'Où part mon argent\u00a0?',
      'Mettre à jour mon PEA',
      'Budgétiser un voyage',
      'Qui me doit quoi\u00a0?',
    ])
    expect(PAGE_PHRASES.map(askModule)).toEqual([
      'month-close',
      undefined,
      undefined,
      'pea',
      'envelopes',
      'shared-expenses',
    ])
  })

  it('knows a ready question from any other word', () => {
    expect(isAskPhrase('import-pdf')).toBe(true)
    expect(isAskPhrase('toString')).toBe(false)
    expect(isAskPhrase(undefined)).toBe(false)
  })
})
