import { AnswerFigure, Button } from '@capi/ui'
import type { ComponentProps } from 'react'
import { HoldingsPicker } from '#/components/holdings'
import { StepTitle } from './parts'

/**
 * What an account holds, one after the other (#1955, the owner's « Un par
 * un », 2027-01-01): the total, the search and the ones already there
 * (`HoldingsPicker`), then the two keys.
 */
export function HoldingsList({
  title,
  note,
  total,
  onBack,
  onDone,
  busy = false,
  ...picker
}: ComponentProps<typeof HoldingsPicker> & {
  title: string
  note?: string
  /** In the title's place once something is there. */
  total: { label: string; value: string } | null
  onBack: () => void
  onDone: () => void
  /** « Continuer » is at work. */
  busy?: boolean
}) {
  return (
    <>
      {total ? (
        <AnswerFigure label={total.label} value={total.value} />
      ) : (
        <StepTitle title={title} note={note} />
      )}
      <HoldingsPicker {...picker} />
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          disabled={busy}
          onClick={onBack}
        >
          Retour
        </Button>
        <Button
          size="lg"
          fullWidth
          disabled={picker.held.length === 0}
          loading={busy}
          onClick={onDone}
        >
          Continuer
        </Button>
      </div>
    </>
  )
}
