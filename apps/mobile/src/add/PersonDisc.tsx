import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { Disc } from '#/ui/Disc'

const TONES: readonly Tone[] = [
  'chart1',
  'chart2',
  'chart3',
  'chart4',
  'chart5',
  'chart7',
]

/** A person's first letter, in a colour that is always theirs. */
export function PersonDisc({ name, size }: { name: string; size?: number }) {
  const theme = useTheme()
  const sum = [...name.trim().toLowerCase()].reduce(
    (all, letter) => all + (letter.codePointAt(0) ?? 0),
    0,
  )
  return (
    <Disc
      monogram={name}
      color={theme[TONES[sum % TONES.length]]}
      size={size}
    />
  )
}
