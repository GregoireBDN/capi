import { haptic } from '#/lib/haptics'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { useInk } from '#/welcome/ink'

/** The key beside the way on: a pale veil on the blue. */
export function PaleKey({
  label,
  onPress,
}: {
  label: string
  onPress: () => void
}) {
  const ink = useInk()
  return (
    <Press
      accessibilityLabel={label}
      onPress={() => {
        haptic.key()
        onPress()
      }}
      style={{
        minHeight: 54,
        borderRadius: 27,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ink.veil,
      }}
    >
      <T weight={600} color={ink.text}>
        {label}
      </T>
    </Press>
  )
}
