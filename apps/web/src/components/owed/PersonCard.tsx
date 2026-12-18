import type { PersonLine } from './PersonRow'
import { PersonLink } from './PersonRow'

/**
 * One person of « Dépenses partagées » in a card of their own (the owner,
 * 2026-12-18: « chacun sa carte », no bar, no « Compenser » here): their
 * row to their page, where offsetting is done.
 */
export function PersonCard({ person }: { person: PersonLine }) {
  return (
    <li className="card-surface rounded-card p-1">
      <PersonLink person={person} />
    </li>
  )
}
