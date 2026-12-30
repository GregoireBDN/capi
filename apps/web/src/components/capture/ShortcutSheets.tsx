import { Button, SheetBar } from '@capi/ui'
import { CAPTURE_WORDS, SHORTCUTS_APP } from '@capi/shared/capture-setup'
import type { SetupGuide } from '@capi/shared/capture-setup'
import { ExternalLinkIcon } from 'lucide-react'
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
  onInstall,
  onClose,
}: {
  /** The way shown; none closes the panel. */
  guide: SetupGuide | null
  at: number
  onAt: (at: number) => void
  onInstall: () => void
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
              guide={guide}
              at={at}
              onAt={onAt}
              onInstall={onInstall}
              end={
                <Button
                  asChild
                  size="xl"
                  className="grow-[2] basis-auto whitespace-nowrap"
                >
                  <a href={SHORTCUTS_APP}>
                    <ExternalLinkIcon aria-hidden />
                    {CAPTURE_WORDS.openShortcuts}
                  </a>
                </Button>
              }
            />
          </StepFrameBody>
        </>
      )}
    </StepFrame>
  )
}
