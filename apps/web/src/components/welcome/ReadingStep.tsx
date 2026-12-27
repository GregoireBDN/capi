import { foundLines, previewFound, readingTitle } from '@capi/shared/welcome'
import { Button, RingFigure } from '@capi/ui'
import type { ImportDetailDto } from '#/api'
import { FoundLine, StepTitle } from './parts'

/** How far the ring is: the file being read, read, then being written. */
const RING = { reading: 0.3, read: 0.7, writing: 1 } as const

/**
 * 2. « Capi lit »: the import's preview, told in three lines. Nothing is
 * written before « Continuer », which confirms the import; « Annuler »
 * drops it. What comes back each month is looked for once it is confirmed.
 */
export function ReadingStep({
  detail,
  confirming,
  cancelling,
  onConfirm,
  onCancel,
}: {
  /** The preview, once the file is read. */
  detail: ImportDetailDto | undefined
  confirming: boolean
  cancelling: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const found = detail && previewFound(detail)
  const phase = !found ? 'reading' : confirming ? 'writing' : 'read'
  const share = RING[phase]
  return (
    <>
      <RingFigure
        className="mx-auto size-[6.5rem] max-[359px]:size-[5rem] [&_circle]:duration-700"
        value={share}
        label={`${Math.round(share * 100)}\u00a0%`}
        name="Lecture du relevé"
      />
      <StepTitle
        centre
        title={found ? readingTitle(found) : 'Capi lit ton relevé'}
      />
      <ul className="space-y-2" aria-live="polite">
        {found ? (
          foundLines(found).map((line) => (
            <FoundLine key={line}>{line}</FoundLine>
          ))
        ) : (
          <FoundLine done={false}>Opérations</FoundLine>
        )}
        <FoundLine done={false}>Abonnements</FoundLine>
      </ul>
      {found && (
        <div className="mt-auto space-y-2 sm:mt-0">
          <Button
            size="lg"
            fullWidth
            loading={confirming}
            disabled={cancelling}
            onClick={onConfirm}
          >
            Continuer
          </Button>
          <Button
            variant="secondary"
            ghost
            size="lg"
            fullWidth
            loading={cancelling}
            disabled={confirming}
            onClick={onCancel}
          >
            Annuler
          </Button>
        </div>
      )}
    </>
  )
}
