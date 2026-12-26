import type { ExpectedDecision } from '@capi/shared/import-preview'
import { formatCents } from '@capi/shared/money'
import type { ManualExpenseMatchDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { askExpected } from './ask-expected'
import { expectedAnswer } from './expected-answers'
import { DecideRow } from './PreviewLines'

/**
 * A subscription's charge Capi created ahead (#661, « Prévu ») that the file
 * should have and does not, in one line of « À décider »: its name, the
 * answer so far (« Pas prélevé » until one is chosen) and its amount. A tap
 * opens its three answers (`/pas-preleve`). Nothing changes before
 * « Valider ».
 */
export function MissingChargeRow({
  charge,
  year,
  value,
  onChange,
}: {
  charge: ManualExpenseMatchDto
  year: string
  value: ExpectedDecision
  onChange: (action: ExpectedDecision) => void
}) {
  const theme = useTheme()
  const answer = expectedAnswer(value)
  const { name } = charge.expected!
  return (
    <DecideRow
      icon={answer.rowIcon ?? answer.icon}
      color={value === 'keep' ? theme.amber : theme[answer.tone]}
      name={name}
      amount={
        <T weight={600} tabular numberOfLines={1}>
          {formatCents(-charge.amountCents)}
        </T>
      }
      words={answer.row}
      label={`${name}, ${answer.row}`}
      hint="Résilier, plus tard ou supprimer"
      onPress={() => askExpected({ charge, year, value, onAnswer: onChange })}
    />
  )
}
