import { createContext, useContext } from 'react'
import type { ComponentType } from 'react'
import type { TransactionDto, TransactionKind } from '#/api/types.gen'
import type { PendingEntry } from '#/lib/offline/queue'
import type { TransactionEditActions } from './edit-options'
import type { Person } from '@capi/shared/shares'

/**
 * The transaction editor (#398) as rows and pages open it: the props of
 * `ManualTransactionSheet`, which lives in `expenses` and imports this
 * folder, so the editor is handed in through `TransactionEditorProvider`
 * (#975) instead of imported here.
 */
export interface TransactionEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Category preselected when adding (e.g. the envelope tapped). */
  initialCategoryId?: string
  /** Kind preselected when adding (default: expense). */
  initialKind?: TransactionKind
  /** Account preselected when adding (default: the first checking one). */
  initialAccountId?: string
  /** Categories listed first (the envelopes followed this month). */
  suggestedCategoryIds?: readonly string[]
  /**
   * The transaction to edit, a bank row or one entered by hand; absent
   * when adding one. Needs `actions`.
   */
  item?: TransactionDto
  /** What an edit applies, bound to `item` by its row. */
  actions?: TransactionEditActions
  /**
   * « Classer » (#322): an edit opens on « Catégorie » and a tap saves it.
   * Without it, an edit opens on « Options », or on « Catégorie » for a
   * transaction without one.
   */
  startOnCategory?: boolean
  /**
   * Adding what someone else paid (#1270, « Quelqu’un a payé pour moi »):
   * who paid, asked first when not known yet.
   */
  paidBy?: { person: Person | null }
  /**
   * An entry still on the phone to correct (#1294), instead of adding one:
   * opens on « Options », which also hold « Supprimer ».
   */
  pending?: { entry: PendingEntry; onRemove: () => void }
}

const EditorContext =
  createContext<ComponentType<TransactionEditorProps> | null>(null)

/** Gives the rows and pages below it the editor they open. */
export const TransactionEditorProvider = EditorContext.Provider

/** The editor handed in by `TransactionEditorProvider`; nothing without one. */
export function TransactionEditor(props: TransactionEditorProps) {
  const Editor = useContext(EditorContext)
  return Editor ? <Editor {...props} /> : null
}
