import { Button } from '@capi/ui'
import { CircleHelpIcon } from 'lucide-react'

/** Opens the bank's export, step by step (#1594). */
export function GuideLink({ onOpen }: { onOpen: () => void }) {
  return (
    <Button variant="secondary" ghost className="mx-auto flex" onClick={onOpen}>
      <CircleHelpIcon aria-hidden />
      Où trouver mon fichier ?
    </Button>
  )
}
