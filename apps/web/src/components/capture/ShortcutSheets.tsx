import { Button, SheetBar } from '@capi/ui'
import { CAPTURE_WORDS, SHORTCUTS_APP } from '@capi/shared/capture-setup'
import type { SetupGuide } from '@capi/shared/capture-setup'
import { StepFrame, StepFrameBody } from '#/components/sheets'
import { GuideSteps } from './GuideSteps'

/**
 * A way's steps on a phone (#1781): a half panel of one height, its name in
 * the middle, the steps one a screen (`GuideSteps`); the last one opens the
 * iPhone's Raccourcis. A computer shows the same steps in the page, never
 * in a panel (the owner, 2026-12-30). The words are `CAPTURE_GUIDES`,
 * shared with the phone app (#1503).
 */
export function GuideSheet({
  guide,
  at,
  onAt,
  onClose,
}: {
  /** The way shown; none closes the panel. */
  guide: SetupGuide | null
  at: number
  onAt: (at: number) => void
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
            <GuideSteps
              key={guide.key}
              guide={guide}
              at={at}
              onAt={onAt}
              end={
                guide.steps.at(-1)?.describe ? (
                  <Button
                    asChild
                    size="xl"
                    className="min-w-0 flex-[1.8] px-2 whitespace-nowrap max-[360px]:flex-[2.2]"
                  >
                    <a href={SHORTCUTS_APP}>{CAPTURE_WORDS.openShortcuts}</a>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="xl"
                    className="min-w-0 flex-[1.8] px-2 whitespace-nowrap"
                    onClick={onClose}
                  >
                    {CAPTURE_WORDS.done}
                  </Button>
                )
              }
            />
          </StepFrameBody>
        </>
      )}
    </StepFrame>
  )
}
