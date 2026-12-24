import { createContext, useContext } from 'react'
import type { ComponentType } from 'react'
import type { Person } from '@capi/shared/people'

/** The editor adding what someone else paid (#1270), as `owed` opens it. */
interface PaidForMeEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Who paid, asked first when not known yet. */
  paidBy: { person: Person | null }
}

const EditorContext = createContext<ComponentType<PaidForMeEditorProps> | null>(
  null,
)

/**
 * Hands in the « + » flow, which lives in `expenses` and imports this
 * folder (as `TransactionEditorProvider` does, #975).
 */
export const PaidForMeProvider = EditorContext.Provider

/**
 * « Quelqu’un a payé pour moi » from the shared expenses' pages (#1270):
 * the « + » flow with who paid already chosen, or asked first.
 */
export function PaidForMeEditor({
  open,
  onOpenChange,
  person = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  person?: Person | null
}) {
  const Editor = useContext(EditorContext)
  return Editor ? (
    <Editor open={open} onOpenChange={onOpenChange} paidBy={{ person }} />
  ) : null
}
