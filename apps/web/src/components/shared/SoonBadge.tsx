import { SOON } from '@capi/shared/module-settings'
import { Badge } from '@capi/ui'

/** « Bientôt », in the place of a row's arrow or switch: not open yet. */
export function SoonBadge() {
  return (
    <Badge variant="secondary" className="text-muted-foreground">
      {SOON}
    </Badge>
  )
}
