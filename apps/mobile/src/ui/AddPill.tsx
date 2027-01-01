import { Plus } from 'lucide-react-native'
import { useWindowDimensions } from 'react-native'
import { PalePill } from './PalePill'

/** A phone this narrow gets the « + » alone. */
const NARROW = 360

/**
 * « + Ajouter » in full blue (the owner, 2026-12-31: the pale one was hard to
 * see), level with a section's title or at the end of a card; the
 * « + » alone on a small phone, where the name needs the room.
 */
export function AddPill({
  iconOnly = false,
  ...key
}: {
  /** What it adds, for VoiceOver: « Ajouter un budget ». */
  label: string
  disabled?: boolean
  /** The « + » alone, beside a title that already has its key. */
  iconOnly?: boolean
  onPress: () => void
}) {
  const wide = useWindowDimensions().width > NARROW
  return (
    <PalePill
      full
      {...key}
      icon={Plus}
      word={wide && !iconOnly ? 'Ajouter' : undefined}
    />
  )
}
