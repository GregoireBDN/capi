import { describe, expect, it } from 'vitest'
import { type FileReader, FileReaders } from './file-reader'

const reader = (
  format: string,
  accepts: (file: string) => boolean,
): FileReader<string, string> => ({
  format,
  accepts,
  read: (file) => `${format}:${file}`,
})

describe('FileReaders', () => {
  it('finds the first reader that accepts a file, in registration order', () => {
    const readers = new FileReaders([
      reader('a', (file) => file.startsWith('a')),
      reader('ab', (file) => file.startsWith('ab')),
    ])
    readers.register(reader('b', (file) => file.startsWith('b')))
    expect(readers.formats).toEqual(['a', 'ab', 'b'])
    expect(readers.find('abc')?.format).toBe('a')
    expect(readers.find('bc')?.read('bc')).toBe('b:bc')
    expect(readers.find('c')).toBeUndefined()
    expect(readers.get('ab')?.format).toBe('ab')
    expect(readers.get('z')).toBeUndefined()
  })

  it('refuses a second reader for one format', () => {
    const readers = new FileReaders([reader('a', () => true)])
    expect(() => readers.register(reader('a', () => false))).toThrow(
      'A reader is already registered for a',
    )
  })
})
