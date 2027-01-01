import { welcomePicture } from '@capi/shared/welcome-pictures'
import type { PictureFaces, PictureName } from '@capi/shared/welcome-pictures'
import { trustedDrawing } from '#/lib/trusted-types'

const FACES: PictureFaces = {
  text: 'var(--font-sans)',
  figure: 'var(--font-sans)',
  weight: 600,
}

/** A card's scene, drawn by `@capi/shared` with nothing from the user. */
export function NeedPicture({ name }: { name: PictureName }) {
  return (
    <div
      aria-hidden
      className="size-full [&>svg]:block"
      dangerouslySetInnerHTML={{
        __html: trustedDrawing(welcomePicture(name, FACES)),
      }}
    />
  )
}
