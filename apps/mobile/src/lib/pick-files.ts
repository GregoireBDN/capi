import * as DocumentPicker from 'expo-document-picker'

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

/** The phone's files: bank exports and PDFs, several at once. */
export async function pickFiles(
  kind: 'statements' | 'pdf',
): Promise<PickedFile[]> {
  const { assets } = await DocumentPicker.getDocumentAsync({
    type: kind === 'pdf' ? PDF : [...CSV, PDF],
    multiple: kind === 'statements',
    copyToCacheDirectory: true,
  })
  return (assets ?? []).map((asset) => ({
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? (/\.pdf$/i.test(asset.name) ? PDF : CSV[0]),
    size: asset.size ?? null,
    file: asset.file,
  }))
}
