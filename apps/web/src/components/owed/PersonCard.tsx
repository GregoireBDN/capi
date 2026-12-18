import { formatCents } from '#/lib/money'
import type { PersonLine } from './PersonRow'
import { PersonLink } from './PersonRow'

/**
 * One person of « Dépenses partagées » (the owner, 2026-12-18: « C · Un
 * bloc + fine barre », no « Compenser » here, offsetting is done on their
 * page): their row to their page and, when they owe each other both ways,
 * a thin green / orange bar across the card under the row, each part as
 * wide as its way, the net figure staying the answer.
 */
export function PersonCard({ person }: { person: PersonLine }) {
  const both = person.owedToMeCents > 0 && person.iOweCents > 0
  return (
    // One card per person (the owner, 2026-12-18: « chacun sa carte »).
    <li className="glass-card rounded-card p-1">
      <PersonLink
        person={person}
        below={both ? <BothWays person={person} /> : undefined}
      />
    </li>
  )
}

function BothWays({ person }: { person: PersonLine }) {
  const total = person.owedToMeCents + person.iOweCents
  return (
    <>
      <span className="sr-only">
        {`${person.name} vous doit ${formatCents(person.owedToMeCents)}, vous lui devez ${formatCents(person.iOweCents)}`}
      </span>
      {/* Across the whole card, the same length for everyone (the
          owner: « les traits font pas la même taille »). */}
      <span aria-hidden className="flex h-1.5 w-full gap-0.5">
        <span
          className="rounded-full bg-emerald-600 dark:bg-emerald-500"
          style={{ flex: `${person.owedToMeCents / total} 1 0%` }}
        />
        <span
          className="rounded-full bg-orange-500"
          style={{ flex: `${person.iOweCents / total} 1 0%` }}
        />
      </span>
    </>
  )
}
