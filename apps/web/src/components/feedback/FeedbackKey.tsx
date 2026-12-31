import { MessageCircleWarningIcon } from 'lucide-react'
import { useState } from 'react'
import { Button, cn } from '@capi/ui'
import type { UserDto } from '#/api'
import { CHROME_DISC } from '#/components/app-shell'
import { FeedbackSheet } from './FeedbackSheet'
import { usePagePicture } from './use-page-picture'

/**
 * The testers' key (#1686, the owner's choice, 2026-12-29: « en haut, près
 * de la loupe »): says something about the page shown. For a tester only;
 * the API refuses anyone else.
 */
export function FeedbackKey({ user }: { user: Pick<UserDto, 'testerSince'> }) {
  return user.testerSince ? <TesterKey /> : null
}

function TesterKey() {
  const [open, setOpen] = useState(false)
  // One panel for each time it is opened, never the last one's strokes.
  const [turn, setTurn] = useState(0)
  const { picture, take } = usePagePicture()
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        data-head-key="message"
        aria-label="Faire un retour"
        title="Faire un retour"
        onClick={() => {
          setTurn(turn + 1)
          setOpen(true)
          void take()
        }}
        className={cn(
          CHROME_DISC,
          'rounded-full bg-clip-border [&_svg]:size-[20px]',
        )}
      >
        <MessageCircleWarningIcon />
      </Button>
      <FeedbackSheet
        key={turn}
        open={open}
        onClose={() => setOpen(false)}
        picture={picture}
      />
    </>
  )
}
