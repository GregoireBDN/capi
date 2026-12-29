import { StepAmount } from '#/amount/StepAmount'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/**
 * The amount of a plan as the form's big figure, on a white card between −
 * and + keys (`StepAmount`). Under it « par mois », or what is wrong once
 * « Enregistrer » was pressed.
 */
export function AmountStepper({
  error,
  note = 'par mois',
  ...amount
}: {
  /** « Objectif par mois », for VoiceOver. */
  label: string
  /** As typed. */
  value: string
  stepCents: number
  error: string | null
  autoFocus: boolean
  /** What the amount is, under it. */
  note?: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 14 }}>
      <StepAmount {...amount} error={error ?? undefined} />
      <T
        size={16.5}
        color={error ? theme.destructive : theme.muted}
        accessibilityLiveRegion={error ? 'polite' : 'none'}
        style={{ textAlign: 'center' }}
      >
        {error ?? note}
      </T>
    </Card>
  )
}
