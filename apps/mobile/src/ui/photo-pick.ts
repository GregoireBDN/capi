import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/**
 * A small photo (a contact's, #1227; the account's own, #1580): a square cut on the phone's own screen, then
 * shrunk to a small JPEG under the API's limit, sent as a `data:` address.
 * Redrawn, it keeps nothing of where or when the picture was taken.
 */

/** Side of the stored photo, in pixels: sharp on a 3× phone at 80 pt. */
const PHOTO_SIDE = 256
/** The API's limit (`common/photo/square-photo.rules.ts`). */
const PHOTO_MAX_BYTES = 48 * 1024
const QUALITIES = [0.86, 0.76, 0.66, 0.56, 0.46, 0.36]
/** Four characters of base64 carry three bytes. */
const base64Bytes = (base64: string) => Math.floor((base64.length * 3) / 4)

const SQUARE = {
  mediaTypes: ['images' as const],
  allowsEditing: true,
  aspect: [1, 1] as [number, number],
  quality: 1,
}

/** The picture as the small JPEG the API keeps, its quality lowered until it fits. */
async function smallJpeg(uri: string): Promise<string> {
  let last = ''
  for (const compress of QUALITIES) {
    const { base64 } = await manipulateAsync(
      uri,
      [{ resize: { width: PHOTO_SIDE, height: PHOTO_SIDE } }],
      { compress, format: SaveFormat.JPEG, base64: true },
    )
    last = base64 ?? ''
    if (last && base64Bytes(last) <= PHOTO_MAX_BYTES) break
  }
  if (!last) throw new Error('no picture')
  return `data:image/jpeg;base64,${last}`
}

/** A photo taken or chosen, cut square: its `data:` address, or why not. */
export async function pickPhoto(
  source: 'camera' | 'photos',
): Promise<string | 'denied' | null> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync()
    if (!granted) return 'denied'
  }
  // The photo library needs no permission: the iPhone hands over one photo.
  const { assets } = await (source === 'camera'
    ? ImagePicker.launchCameraAsync(SQUARE)
    : ImagePicker.launchImageLibraryAsync(SQUARE))
  const asset = assets?.at(0)
  return asset ? smallJpeg(asset.uri) : null
}
