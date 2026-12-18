import { OwedTalkBar } from './OwedTalkBar'
import type { PersonLine } from './PersonRow'
import { PersonLink } from './PersonRow'

/**
 * One person of « Dépenses partagées » (the owner, 2026-12-18: « un élément
 * par contact », no cards, no « Compenser » here): their row to their page
 * and, when they owe each other both ways, the two-way bar of their page
 * (#1179) under it, in the same link; offsetting is done on their page.
 */
export function PersonCard({ person }: { person: PersonLine }) {
  const both = person.owedToMeCents > 0 && person.iOweCents > 0
  return (
    <li>
      <PersonLink
        person={person}
        below={
          both && (
            <OwedTalkBar
              name={person.name}
              owedToMeCents={person.owedToMeCents}
              iOweCents={person.iOweCents}
              comingIn={null}
              comingOut={null}
            />
          )
        }
      />
    </li>
  )
}
