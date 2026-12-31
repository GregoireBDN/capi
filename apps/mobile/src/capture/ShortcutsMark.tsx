import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'

/**
 * Raccourcis's mark, redrawn: two tilted squares over one another on a dark
 * tile. Apple's own picture is not in the repository.
 */
export function ShortcutsMark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 34 34">
      <Defs>
        <LinearGradient id="a" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ff5fa2" />
          <Stop offset="1" stopColor="#ff9d4d" />
        </LinearGradient>
        <LinearGradient id="b" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#31d6f5" />
          <Stop offset="1" stopColor="#4b6bff" />
        </LinearGradient>
      </Defs>
      <Rect width={34} height={34} rx={9} fill="#1d1f3a" />
      <Rect
        x={10}
        y={6}
        width={14}
        height={14}
        rx={4}
        transform="rotate(45 17 13)"
        fill="url(#a)"
      />
      <Rect
        x={10}
        y={14}
        width={14}
        height={14}
        rx={4}
        transform="rotate(45 17 21)"
        fill="url(#b)"
        opacity={0.9}
      />
    </Svg>
  )
}
