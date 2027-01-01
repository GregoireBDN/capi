import { Button } from '@capi/ui'
import { createPortal } from 'react-dom'
import {
  useInShell,
  usePageEndSlot,
  useRegisteredPageActions,
  useSetPageEndSlot,
} from './page-actions'
import type { PageAction } from './page-actions'

/** The foot of every page's column, where its rare actions go (#1541). */
export function PageEndSlot() {
  const setSlot = useSetPageEndSlot()
  return <div ref={setSlot} data-page-end className="mt-6 empty:hidden" />
}

/**
 * What a page does now and then (« Modifier le compte »): wide white keys at
 * its very end, one under the other, as in the phone app (#1541). Those of
 * its sections, then its own. Outside the shell (a component
 * test) they are under the title.
 */
export function PageEndActions({
  actions,
}: {
  actions: readonly PageAction[]
}) {
  const inShell = useInShell()
  const slot = usePageEndSlot()
  const registered = useRegisteredPageActions()
  const all = [...registered, ...actions]
  if (all.length === 0) return null
  const keys = (
    <div className="grid gap-2">
      {all.map((action) => (
        <Button
          key={action.label}
          size="lg"
          variant="secondary"
          className="bg-card shadow-glass-sm hover:bg-accent w-full max-[360px]:text-[0.75rem]"
          iconStart={action.icon}
          loading={action.loading}
          disabled={action.disabled}
          onClick={action.onSelect}
        >
          {action.label}
        </Button>
      ))}
    </div>
  )
  if (!inShell) return keys
  return slot && createPortal(keys, slot)
}
