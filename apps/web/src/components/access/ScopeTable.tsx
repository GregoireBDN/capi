import { CheckIcon, MinusIcon } from 'lucide-react'
import { SCOPE_LABELS, SCOPE_TABLE } from '@capi/shared/access-labels'

const GRID =
  'grid grid-cols-[1fr_56px_72px] items-center [overflow-wrap:normal]'

function Mark({ yes }: { yes: boolean }) {
  return yes ? (
    <CheckIcon aria-label="Oui" className="text-success mx-auto size-5" />
  ) : (
    <MinusIcon
      aria-label="Non"
      className="text-muted-foreground/50 mx-auto size-5"
    />
  )
}

/**
 * « Que peut faire … ? » (#1289, the owner's table): one line per thing and
 * a ✓ under « Lire » and « Classer », then the two keys that choose. No
 * paragraph: nothing deletes, and that line says it.
 */
export function ScopeTable({
  onChoose,
}: {
  onChoose: (scope: 'read' | 'write') => void
}) {
  return (
    <div className="space-y-3">
      <table
        aria-label="Ce qu’il peut faire"
        className="card-surface rounded-card block p-3"
      >
        <thead className="block">
          <tr
            className={`${GRID} text-muted-foreground pb-1 text-center text-[12px] font-semibold`}
          >
            <td />
            <th scope="col">Lire</th>
            <th scope="col">Classer</th>
          </tr>
        </thead>
        <tbody className="block">
          {SCOPE_TABLE.map(({ key, label, read, write }) => (
            <tr key={key} className={`${GRID} min-h-9 text-[15px]`}>
              <th scope="row" className="text-left font-normal">
                {label}
              </th>
              <td>
                <Mark yes={read} />
              </td>
              <td>
                <Mark yes={write} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChoose('read')}
          className="bg-muted focus-visible:ring-ring/50 min-h-11 flex-1 rounded-full text-[15px] font-medium outline-none focus-visible:ring-[3px]"
        >
          {SCOPE_LABELS.read}
        </button>
        <button
          type="button"
          onClick={() => onChoose('write')}
          className="key-primary focus-visible:ring-ring/50 min-h-11 flex-1 rounded-full text-[15px] font-medium outline-none focus-visible:ring-[3px]"
        >
          {SCOPE_LABELS.write}
        </button>
      </div>
    </div>
  )
}
