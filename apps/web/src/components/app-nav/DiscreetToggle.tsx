import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { Button, cn } from '@capi/ui'
import { setDiscreet, useDiscreet } from '@capi/ui/lib/discreet'
import { CHROME_DISC } from '#/components/app-shell'

/**
 * « Mode discret » (#888): the header's eye, on every page and width, hides
 * every amount on screen (`@capi/ui/lib/discreet`) or shows them again. Its
 * icon is the state: an open eye while amounts show, a crossed one while
 * they are hidden. Remembered on this device only.
 */
export function DiscreetToggle({ className }: { className?: string }) {
  const discreet = useDiscreet()
  const label = discreet ? 'Afficher les montants' : 'Masquer les montants'
  return (
    <Button
      type="button"
      variant="secondary"
      iconOnly
      data-head-key="eye"
      aria-pressed={discreet}
      aria-label={label}
      title={label}
      onClick={() => setDiscreet(!discreet)}
      // The same white disc as the page's « ⋮ » (`PageHeader`, E #1088).
      className={cn(
        CHROME_DISC,
        'rounded-full bg-clip-border [&_svg]:size-[20px]',
        className,
      )}
    >
      {discreet ? <EyeOffIcon /> : <EyeIcon />}
    </Button>
  )
}
