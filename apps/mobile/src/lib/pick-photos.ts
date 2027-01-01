import * as ImagePicker from 'expo-image-picker'
import type { PickedFile } from './pick-files'

/** A photo is sent as a JPEG of this quality: read by eye, a tenth the size. */
const PHOTO = { mediaTypes: ['images' as const], quality: 0.6 }

/** The phone's camera, or its photos; nothing is sent yet. */
export async function pickPhotos(
  source: 'camera' | 'photos',
  several = false,
): Promise<PickedFile[] | 'denied'> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync()
    if (!granted) return 'denied'
  }
  // The photo library needs no permission: the iPhone hands over the chosen.
  const { assets } = await (source === 'camera'
    ? ImagePicker.launchCameraAsync(PHOTO)
    : ImagePicker.launchImageLibraryAsync({
        ...PHOTO,
        allowsMultipleSelection: several,
      }))
  return (assets ?? []).map((asset) => ({
    uri: asset.uri,
    name: asset.fileName ?? 'recu.jpg',
    type: asset.mimeType ?? 'image/jpeg',
    size: asset.fileSize ?? null,
    file: asset.file,
  }))
}

/** What to say when the iPhone keeps its camera from Capi. */
export const CAMERA_DENIED = 'Appareil photo bloqué : autorise-le dans Réglages'
