import { expect, it } from 'vitest'
import { givenSheets } from './given-sheets'

const given = (...names: string[]) =>
  givenSheets(names.map((name) => ({ file: { name } })))

it('a line a file: its name, and a colour for what it is (#1676)', () => {
  const { sheets, others } = given(
    'Relevé octobre.pdf',
    'Export.csv',
    'Fiche de paie.pdf',
    'IMG_2041.jpg',
  )
  expect(sheets.map(({ name, kind, tone }) => [name, kind, tone])).toEqual([
    ['Relevé octobre', 'page', 'orange'],
    ['Export', 'table', 'green'],
    ['Fiche de paie', 'page', 'pink'],
    ['Photo', 'photo', 'violet'],
  ])
  expect(others).toBeNull()
})

it('five lines at most, the last one for the others', () => {
  const names = (count: number) =>
    Array.from({ length: count }, (_, at) => `Relevé ${at + 1}.pdf`)
  expect(given(...names(5)).sheets).toHaveLength(5)
  expect(given(...names(5)).others).toBeNull()
  const { sheets, others } = given(...names(12))
  expect(sheets).toHaveLength(4)
  expect(others).toBe('et 8 autres')
})
