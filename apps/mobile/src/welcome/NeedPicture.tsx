import { welcomePicture } from '@capi/shared/welcome-pictures'
import type { PictureName } from '@capi/shared/welcome-pictures'
import { SvgXml } from 'react-native-svg'
import { face } from '#/ui/T'

const FACES = { text: face(600), figure: face(600) }

/** A card's scene, the web's own (`@capi/shared/welcome-pictures`). */
export function NeedPicture({ name }: { name: PictureName }) {
  return <SvgXml xml={welcomePicture(name, FACES)} width="100%" height="100%" />
}
