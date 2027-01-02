import { Button } from '@capi/ui'
import { HistoryIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SnapshotDto } from '#/api/types.gen'
import {
  VALUE_HISTORY_WORDS,
  valueHistorySummary,
} from '@capi/shared/account-values'
import type { ValueHistoryKind } from '@capi/shared/account-values'
import type { AccountDetail } from '#/components/account-core'
import { SnapshotRows } from './SnapshotList'

/** What a value of the list opens, and whether another can be typed. */
export interface ValueEditing {
  /** The panel's page for a value, or for a new one without it. */
  editor: (back: () => void, snapshot?: SnapshotDto) => ReactNode
  /** False in a PEA or a compte-titres (#1955): no value is typed there. */
  adds: boolean
  /** The values with something behind them; all of them without it. */
  opens?: (snapshot: SnapshotDto) => boolean
}

/**
 * An account's recorded values (#420): one row of « Plus d’informations »
 * (#447), whose panel lists them newest first, a tap opening one in
 * `SnapshotEditor` in its place (correct, delete, #1279), with adding one.
 * A date and an amount per row (#1340), a small sheet for a value that
 * comes from a statement of the lines. An investment's values, a bank
 * account's statement balances, a meal-voucher card's corrections. Absent
 * on an archived account without any.
 */
export function valueHistoryDetail({
  kind,
  snapshots,
  statements,
  editing,
}: {
  kind: ValueHistoryKind
  snapshots: SnapshotDto[]
  /** The statement of the lines a day's value comes from, in words (#1281). */
  statements?: ReadonlyMap<string, string>
  /** Absent when the account can't be changed (archived). */
  editing?: ValueEditing
}): AccountDetail | null {
  if (snapshots.length === 0 && !editing?.adds) return null
  const words = VALUE_HISTORY_WORDS[kind]
  return {
    id: `value-history-${kind}`,
    icon: HistoryIcon,
    label: words.label,
    summary: valueHistorySummary(kind, snapshots.length),
    description: words.about,
    content: (panel) => (
      <>
        {editing?.adds && (
          <Button
            className="w-full"
            iconStart={<PlusIcon />}
            aria-label={words.add}
            onClick={() => panel.edit((back) => editing.editor(back))}
          >
            Ajouter
          </Button>
        )}
        {snapshots.length > 0 && (
          <SnapshotRows
            snapshots={snapshots}
            statements={statements}
            onEdit={
              editing &&
              ((snapshot) =>
                panel.edit((back) => editing.editor(back, snapshot)))
            }
            opens={editing?.opens}
            label={words.label}
            editLabel={editing?.adds ? words.editLabel : 'Valeur du'}
          />
        )}
      </>
    ),
  }
}
