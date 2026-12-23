import { Redirect, useLocalSearchParams } from 'expo-router'
import { Frame } from '#/gallery/Frame'
import { PARTS } from '#/gallery/parts'

export default function GalleryPart() {
  const { partie } = useLocalSearchParams<{ partie: string }>()
  if (!Object.hasOwn(PARTS, partie)) return <Redirect href="/galerie" />
  const { title, Part } = PARTS[partie]
  return (
    <Frame title={title}>
      <Part />
    </Frame>
  )
}
