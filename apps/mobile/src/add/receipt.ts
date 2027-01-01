import * as DocumentPicker from 'expo-document-picker'
import type { PickedFile } from '#/lib/pick-files'
import { pickPhotos } from '#/lib/pick-photos'

/** A receipt chosen (#889): filed in the vault at ✓, on its operation. */
export type Receipt = PickedFile

/** 10 MB, as the vault (#789). */
const RECEIPT_MAX_BYTES = 10 * 1024 * 1024

export type ReceiptSource = 'camera' | 'photos' | 'file'

/** What a pick ends with: a receipt, nothing, or why it cannot be one. */
export type Picked = Receipt | 'denied' | 'too-big' | null

async function photo(
  source: 'camera' | 'photos',
): Promise<Receipt | 'denied' | null> {
  const picked = await pickPhotos(source)
  return picked === 'denied' ? picked : (picked.at(0) ?? null)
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
