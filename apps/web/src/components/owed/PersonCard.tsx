import type { PersonLine } from '@capi/shared/owed'
import { PersonLink } from './PersonRow'

/**
 * One person of « Dépenses partagées » in a card of their own (the owner,
 * 2026-12-18: « chacun sa carte », no bar): their row to their page.
 * Nothing to offset: the refund counts everything entered (#1230).
 */
export function PersonCard({ person }: { person: PersonLine }) {
  return (
    <li className="card-surface rounded-card p-1">
      <PersonLink person={person} />
    </li>
  )
}
