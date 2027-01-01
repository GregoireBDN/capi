import * as DocumentPicker from 'expo-document-picker'
import { File as PhoneFile } from 'expo-file-system'

/** A file chosen on the phone; nothing is sent yet. */
export interface PickedFile {
  uri: string
  name: string
  /** Its media type as the phone says it; the API reads the file's own. */
  type: string
  size: number | null
  /** The browser build's own file. */
  file?: File
}

const CSV = ['text/csv', 'text/comma-separated-values', 'application/csv']
const PDF = 'application/pdf'
/** A platform's export; a .zip is told apart, not greyed without a word. */
const EXPORT = [...CSV, 'application/vnd.ms-excel', 'application/zip']
const KINDS = { statements: [...CSV, PDF], pdf: PDF, export: EXPORT }

/** A file's media type when the phone does not say it: its name's. */
export const typeOfName = (name: string) =>
  /\.pdf$/i.test(name) ? PDF : 'text/csv'

/** The phone's files: bank exports and PDFs, several at once; or one other. */
export async function pickFiles(
  kind: keyof typeof KINDS,
): Promise<PickedFile[]> {
  const { assets } = await DocumentPicker.getDocumentAsync({
    type: KINDS[kind],
    multiple: kind === 'statements',
    copyToCacheDirectory: true,
  })
  return (assets ?? []).map((asset) => ({
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? typeOfName(asset.name),
    size: asset.size ?? null,
    file: asset.file,
  }))
}

/**
 * A file of the phone as a form's part. Expo's `fetch`, which the app uses,
 * refuses React Native's `{ uri }` part before anything is sent (#1577): it
 * wants the file's bytes, read here when the form is written. The browser
 * build hands over its own file.
 */
export const filePart = (file: {
  uri: string
  name: string
  type: string
  file?: File
}): Blob =>
  (file.file ?? {
    name: file.name,
    type: file.type,
    bytes: () => new PhoneFile(file.uri).bytes(),
  }) as Blob

/** A body of files and texts, written as a form. */
export const asForm = (body: unknown) => {
  const form = new FormData()
  const parts = Object.entries(body as Record<string, string | Blob>)
  for (const [name, value] of parts) form.append(name, value)
  return form
}
