import { expect, it, vi } from 'vitest'

// Expo's own writer of a form, as the app's `fetch` calls it (#1577): a new
// Expo that reads a part another way fails here, not on the phone.
import { convertFormDataAsync } from 'expo/src/winter/fetch/convertFormData'
import { filePart } from './pick-files'

vi.mock('expo-document-picker', () => ({}))
vi.mock('expo-file-system', () => ({
  File: class {
    constructor(readonly uri: string) {}
    bytes = async () =>
      new TextEncoder().encode('Jour;Sortie\n02/12/2026;4,20\n')
  },
}))

/** A form as Expo's patch of React Native's FormData iterates it. */
const form = (parts: [string, unknown][]) =>
  ({ entries: () => parts }) as unknown as FormData

const file = {
  uri: 'file:///x/releve.csv',
  name: 'relevé.csv',
  type: 'text/csv',
}

it('the old { uri } part is refused before anything is sent', async () => {
  await expect(
    convertFormDataAsync(form([['file', file]]), 'b'),
  ).rejects.toThrow('Unsupported FormDataPart implementation')
})

it('the new part is written with its name, type and bytes', async () => {
  const { body } = await convertFormDataAsync(
    form([
      ['file', filePart(file)],
      ['accountId', 'abc'],
    ]),
    'b',
  )
  const text = new TextDecoder().decode(body)
  expect(text).toContain('filename="relev%C3%A9.csv"')
  expect(text).toContain('content-type: text/csv')
  expect(text).toContain('02/12/2026;4,20')
  expect(text).toContain('name="accountId"')
})
