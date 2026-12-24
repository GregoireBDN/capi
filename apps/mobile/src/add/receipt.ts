import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'

/** A receipt chosen (#889): filed in the vault at ✓, on its operation. */
export interface Receipt {
  uri: string
  name: string
  /** Its media type as the phone says it; the API reads the file's own. */
  type: string
  size: number | null
  /** The browser build's own file. */
  file?: File
}

/** 10 MB, as the vault (#789). */
const RECEIPT_MAX_BYTES = 10 * 1024 * 1024

export type ReceiptSource = 'camera' | 'photos' | 'file'

/** What a pick ends with: a receipt, nothing, or why it cannot be one. */
export type Picked = Receipt | 'denied' | 'too-big' | null

/** A photo is sent as a JPEG of this quality: read by eye, a tenth the size. */
const PHOTO = { mediaTypes: ['images' as const], quality: 0.6 }

async function photo(
  source: 'camera' | 'photos',
): Promise<Receipt | 'denied' | null> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync()
    if (!granted) return 'denied'
  }
  // The photo library needs no permission: the iPhone hands over one photo.
  const { assets } = await (source === 'camera'
    ? ImagePicker.launchCameraAsync(PHOTO)
    : ImagePicker.launchImageLibraryAsync(PHOTO))
  const asset = assets?.at(0)
  if (!asset) return null
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'recu.jpg',
    type: asset.mimeType ?? 'image/jpeg',
    size: asset.fileSize ?? null,
    file: asset.file,
  }
}

async function file(): Promise<Receipt | null> {
  const { assets } = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
  })
  const asset = assets?.at(0)
  if (!asset) return null
  return {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? 'application/pdf',
    size: asset.size ?? null,
    file: asset.file,
  }
}

/** The phone's camera, its photos or its files; nothing is sent yet. */
export async function pickReceipt(source: ReceiptSource): Promise<Picked> {
  const picked = await (source === 'file' ? file() : photo(source))
  if (picked && picked !== 'denied' && (picked.size ?? 0) > RECEIPT_MAX_BYTES)
    return 'too-big'
  return picked
}

/** « Photo · 1,2 Mo », « PDF ». */
export function receiptWords({ type, size }: Receipt): string {
  const kind = type === 'application/pdf' ? 'PDF' : 'Photo'
  if (!size) return kind
  const mega = size / (1024 * 1024)
  const text =
    mega >= 1
      ? `${mega.toFixed(1).replace('.', ',')} Mo`
      : `${Math.max(Math.round(size / 1024), 1)} Ko`
  return `${kind} · ${text}`
}
