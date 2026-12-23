import { router } from 'expo-router'
import { View } from 'react-native'
import { Frame } from '#/gallery/Frame'
import { PARTS } from '#/gallery/parts'
import { haptic } from '#/lib/haptics'
import { Row } from '#/ui/Row'

/** Every component, to look at on a phone: see `GALLERY`. */
export default function Gallery() {
  return (
    <Frame title="Galerie">
      <View style={{ gap: 11 }}>
        {Object.entries(PARTS).map(([partie, { title }]) => (
          <Row
            key={partie}
            card
            title={title}
            onPress={() => {
              haptic.open()
              router.push({ pathname: '/galerie/[partie]', params: { partie } })
            }}
          />
        ))}
      </View>
    </Frame>
  )
}
