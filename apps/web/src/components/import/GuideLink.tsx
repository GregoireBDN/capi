import { Button } from '@capi/ui'

/** Opens the bank's export, step by step (#1594): a blue link, as in the app. */
export function GuideLink({ onOpen }: { onOpen: () => void }) {
  return (
    <Button variant="primary" ghost className="mx-auto flex" onClick={onOpen}>
      Où trouver mon fichier ?
    </Button>
  )
}
