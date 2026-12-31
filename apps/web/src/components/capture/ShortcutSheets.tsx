import { SheetBar } from '@capi/ui'
import type { SetupGuide } from '@capi/shared/capture-setup'
import { StepFrame, StepFrameBody } from '#/components/sheets'
import { GuideSteps } from './GuideSteps'

/**
 * Setting a way up on a phone (#1781, #1821): a half panel of one height,
 * its name in the middle. A computer shows the same in the page, never in a
 * panel (the owner, 2026-12-30).
 */
export function GuideSheet({
  guide,
  onClose,
}: {
  /** The way shown; none closes the panel. */
  guide: SetupGuide | null
  onClose: () => void
}) {
  return (
    <StepFrame
      open={guide !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      steady
      unsaved={false}
    >
      {guide && (
        <>
          <SheetBar title={guide.title} />
          <StepFrameBody className="flex flex-col pt-2">
            <GuideSteps key={guide.key} guide={guide} onDone={onClose} />
          </StepFrameBody>
        </>
      )}
    </StepFrame>
  )
}
