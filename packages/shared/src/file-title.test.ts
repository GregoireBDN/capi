import { expect, it } from 'vitest'
import { fileTitle } from './file-title'

it('a file without its ending, a camera’s name never shown (#1676)', () => {
  expect(fileTitle('Relevé octobre.pdf', 'Document')).toBe('Relevé octobre')
  expect(fileTitle('export.CSV', 'Document')).toBe('export')
  expect(fileTitle('Ticket pharmacie.jpg', 'Photo')).toBe('Ticket pharmacie')
  for (const name of [
    'IMG_2041.HEIC',
    '20261014_120455.jpg',
    'PXL_20261014.webp',
    '3F2504E0-4F89-11D3-9A0C-0305E82C3301.png',
    '.pdf',
  ])
    expect(fileTitle(name, 'Photo'), name).toBe('Photo')
  // A bank names its files with numbers: they tell them apart.
  expect(fileTitle('20261031.pdf', 'Document')).toBe('20261031')
  expect(fileTitle('tableau.xlsx', 'Document')).toBe('tableau.xlsx')
})
