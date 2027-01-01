import { describe, expect, it } from 'vitest'
import type { FilingDocument, FilingPart } from './document-filing'
import { filingPlaces } from './document-filing'
import {
  fileKey,
  givenAnswer,
  givenBubbles,
  givenTitle,
  handOverFiles,
  keepKey,
} from './given-files'
import type { GivenFile } from './given-files'

const accounts = [
  { id: 'courant', name: 'Compte courant' },
  { id: 'livret', name: 'Livret A' },
]
const part = (own: Partial<FilingPart> = {}): FilingPart => ({
  accountId: 'courant',
  month: '2026-10',
  rowCount: 24,
  ...own,
})
const on = { documents: true, payslips: true }
const given = (
  document: FilingDocument | null,
  own: Partial<GivenFile> = {},
): GivenFile => ({
  file: { name: 'a.pdf' },
  document,
  places: document ? filingPlaces(document, on) : [],
  failed: false,
  ...own,
})
const say = (document: FilingDocument | null, own?: Partial<GivenFile>) =>
  givenAnswer(given(document, own), accounts, '2026')
const statement = (...parts: FilingPart[]) =>
  ({ kind: 'statement', csv: false, parts }) as const

describe('what Capi says of a file given to it (#1676)', () => {
  it('a statement: its operations, its month, its account', () => {
    expect(say(statement(part()))).toEqual({
      kind: 'known',
      place: 'statement',
      title: 'Relevé CIC',
      big: '24 opérations',
      under: 'Octobre · Compte courant',
      aside: 'Octobre',
    })
    expect(
      say(statement(part(), part({ accountId: 'livret', rowCount: 1 }))),
    ).toMatchObject({ big: '25 opérations', under: 'Octobre · 2 comptes' })
    // Nobody knows its account yet: « Ranger » asks.
    expect(say(statement(part({ accountId: null })))).toMatchObject({
      under: 'Octobre',
    })
  })

  it('an export of several months says how many operations in a row', () => {
    const document = {
      kind: 'statement' as const,
      csv: true,
      parts: [part({ month: null, accountId: null })],
    }
    expect(say(document)).toMatchObject({
      title: 'Relevé',
      under: null,
      aside: '24 opérations',
    })
  })

  it('a payslip, read or not', () => {
    const document = { kind: 'payslip', month: '2026-10', employer: 'Atelier' }
    expect(say(document as FilingDocument)).toMatchObject({
      place: 'payslip',
      big: 'Octobre 2026',
      under: 'Atelier',
      aside: 'Octobre',
    })
    expect(say({ kind: 'payslip', month: null, employer: null })).toMatchObject(
      { title: 'Fiche de paie', big: null, under: null },
    )
  })

  it('a receipt by what it prints, a photo without a figure', () => {
    const receipt = { amountCents: 42_800, day: '2026-10-14' }
    expect(say({ kind: 'unknown' }, { receipt })).toMatchObject({
      place: 'receipt',
      title: 'Justificatif',
      big: '428,00\u00a0€',
      under: '14 oct.',
      aside: '428,00\u00a0€',
    })
    expect(say({ kind: 'photo' })).toMatchObject({
      place: 'receipt',
      big: null,
      under: 'À relier à son opération',
    })
  })

  it('an assistant for what Capi cannot read, a reason for the rest', () => {
    expect(say({ kind: 'unknown' })).toEqual({ kind: 'unread', keeps: true })
    expect(
      say({ kind: 'blocked', reason: 'Capi ne sait pas le lire' }),
    ).toEqual({ kind: 'unread', keeps: false })
    expect(
      say({ kind: 'blocked', reason: 'Protégé par un mot de passe' }),
    ).toEqual({ kind: 'refused', reason: 'Protégé par un mot de passe' })
    expect(say(null)).toEqual({ kind: 'reading' })
    expect(say(null, { failed: true })).toEqual({ kind: 'failed' })
  })

  it('several together: « Ranger » takes all but the two others', () => {
    const files = [
      given(statement(part())),
      given(null),
      given({ kind: 'unknown' }),
      given({ kind: 'blocked', reason: 'Plus de 10 Mo' }),
    ]
    const { rows, unread, filed } = givenBubbles(files, accounts)
    expect(rows.map((row) => row.given)).toEqual([files[0], files[1], files[3]])
    expect(unread.map((row) => row.given)).toEqual([files[2]])
    expect(filed).toEqual([files[0], files[1]])
    expect(fileKey(filed.length)).toBe('Ranger les 2')
    expect(fileKey(1)).toBe('Ranger')
  })
})

it('the user’s bubble names one file, counts several', () => {
  expect(givenTitle([{ name: 'Relevé octobre.pdf' }])).toBe('Relevé octobre')
  expect(givenTitle([{ name: 'IMG_2041.jpg', type: 'image/jpeg' }])).toBe(
    'Photo',
  )
  expect(givenTitle([{ name: 'a.pdf' }, { name: 'b.csv' }])).toBe('2 fichiers')
})

describe('handing a file over', () => {
  it('opens the assistant connected, without the file’s name', () => {
    const { title, steps, link } = handOverFiles(1, ['chatgpt', 'claude'])
    expect(title).toBe('Claude sait lire ce fichier, pas\u00a0Capi')
    expect(steps).toEqual(['Ouvrir Claude', 'Y ajouter ce fichier', 'Envoyer'])
    expect(link?.href).toMatch(/^https:\/\/claude\.ai\/new\?q=Capi%20ne/)
    expect(handOverFiles(1, ['chatgpt']).title).toMatch(/^ChatGPT sait/)
  })

  it('none connected: Claude is named, its key connects it', () => {
    expect(handOverFiles(2, [])).toMatchObject({
      title: 'Claude sait lire ces 2 fichiers, pas\u00a0Capi',
      link: null,
      connect: 'Branchez-le à Capi une fois, puis donnez-lui ces 2 fichiers.',
    })
    expect([1, 2].map(keepKey)).toEqual([
      'Le garder dans Capi',
      'Les garder dans Capi',
    ])
  })
})
