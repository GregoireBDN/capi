import { Button } from '@capi/ui'
import { ClipboardPasteIcon, HistoryIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SnapshotDto } from '#/api/types.gen'
import {
  VALUE_HISTORY_WORDS,
  valueHistorySummary,
} from '@capi/shared/account-values'
import type { ValueHistoryKind } from '@capi/shared/account-values'
import type { AccountDetail } from '#/components/account-core'
import { SnapshotRows } from './SnapshotList'

/**
 * An account's recorded values (#420): one row of « Plus d’informations »
 * (#447), whose panel lists them newest first, a tap opening one in
 * `SnapshotEditor` in its place (correct, delete, #1279), with adding one and pasting a history.
 * An investment's values with the invested amount that counts, a bank
 * account's statement balances, a meal-voucher card's corrections. Absent
 * on an archived account without any.
 */
export function valueHistoryDetail({
  kind,
  snapshots,
  withContributions,
  invested,
  editor,
  onPaste,
}: {
  kind: ValueHistoryKind
  snapshots: SnapshotDto[]
  withContributions: boolean
  /** The invested amount that counts at each date (#360). */
  invested?: ReadonlyMap<string, number | null>
  /** Absent when the account can't be changed (archived). */
  editor?: (back: () => void, snapshot?: SnapshotDto) => ReactNode
  onPaste?: () => void
}): AccountDetail | null {
  if (snapshots.length === 0 && !editor) return null
  const words = VALUE_HISTORY_WORDS[kind]
  return {
    id: `value-history-${kind}`,
    icon: HistoryIcon,
    label: words.label,
    summary: valueHistorySummary(kind, snapshots.length),
    description: words.about,
    content: (panel) => (
      <>
        {(editor || onPaste) && (
          <div className="flex gap-2">
            {editor && (
              <Button
                className="flex-1"
                iconStart={<PlusIcon />}
                aria-label={words.add}
                onClick={() => panel.edit((back) => editor(back))}
              >
                Ajouter
              </Button>
            )}
            {onPaste && (
              <Button
                outline
                variant="secondary"
                className="flex-1"
                iconStart={<ClipboardPasteIcon />}
                aria-label="Coller un historique"
                onClick={() => {
                  panel.close()
                  onPaste()
                }}
              >
                Coller
              </Button>
            )}
          </div>
        )}
        {snapshots.length > 0 && (
          <SnapshotRows
            snapshots={snapshots}
            withContributions={withContributions}
            invested={invested}
            onEdit={
              editor &&
              ((snapshot) => panel.edit((back) => editor(back, snapshot)))
            }
            label={words.label}
            editLabel={words.editLabel}
          />
        )}
      </>
    ),
  }
}
