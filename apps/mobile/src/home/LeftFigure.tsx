import { formatWholeEuros } from '@capi/shared/money'
import { ArrowUp } from 'lucide-react-native'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/** What is left, or by how much it is over. */
export function LeftFigure({
  remainingCents,
  ahead = false,
}: {
  remainingCents: number
  /** Spending faster than the month goes. */
  ahead?: boolean
}) {
  const theme = useTheme()
  const over = remainingCents < 0
  return (
    <>
      {over && <ArrowUp size={16} color={theme.foreground} strokeWidth={3} />}
      <T weight={700} tabular color={!over && ahead ? theme.amber : undefined}>
        {formatWholeEuros(Math.abs(remainingCents))}
      </T>
    </>
  )
}

/** « reste 182 € » or « dépassé de 12 € », for VoiceOver. */
export const leftWords = (remainingCents: number) =>
  `${remainingCents < 0 ? 'dépassé de' : 'reste'} ${formatWholeEuros(Math.abs(remainingCents))}`
